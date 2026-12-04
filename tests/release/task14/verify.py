"""End-to-end checks against the isolated Axios and OpenMetadata Docker fixtures."""

from collections import defaultdict
import json
from pathlib import Path
from statistics import median
import subprocess
from time import perf_counter

import httpx
import psycopg
from psycopg.conninfo import conninfo_to_dict

ROOT = Path("tmp/task14")


def verify():
    root = ROOT / "capacity"
    dsn = (root / "admin-dsn").read_text().strip()
    config = conninfo_to_dict(dsn)
    assert (config.get("host"), config.get("port"), config.get("dbname")) == ("127.0.0.1", "56423", "axios_capacity")
    actors = json.loads((root / "actors.json").read_text())
    owner, other = actors[0], next(item for item in actors if item["owner"] and item["tenant"] != actors[0]["tenant"])
    personal = next(item for item in actors if item["realm"] == "evaluation")
    timings = defaultdict(list)
    outcomes = {}
    source_token = (ROOT / "om-reader-token").read_text().strip()

    def headers(actor, tenant=None):
        return {
            "Authorization": "Bearer " + actor["token"], "X-Axios-Realm": actor["realm"],
            "X-Workspace-Selection": tenant or actor["tenant"],
        }

    with psycopg.connect(dsn, autocommit=True) as db, httpx.Client(
        base_url="http://127.0.0.1:58081/api/v1", trust_env=False, timeout=14,
    ) as api:
        def request(label, method, path, expected=200, actor=owner, json_data=None, auth=None):
            start = perf_counter()
            if path == "integrations/mcp/dispatch":
                # The release edge intentionally does not expose the private MCP dispatch route.
                process = subprocess.run(
                    ["docker", "exec", "-i", "axios-gateway-1", "python", "-c",
                     "import httpx,json,sys; p=json.load(sys.stdin); "
                     "r=httpx.post('http://127.0.0.1:8000/api/v1/integrations/mcp/dispatch', "
                     "headers=p['headers'],json=p['body'],timeout=12,trust_env=False); "
                     "print(json.dumps({'status':r.status_code,'body':r.json()}))"],
                    input=json.dumps({"headers": auth, "body": json_data}), capture_output=True,
                    text=True, timeout=18, check=True,
                )
                result = json.loads(process.stdout)
                status, data = result["status"], result["body"]
            else:
                response = api.request(method, path, headers=auth or headers(actor), json=json_data)
                status, data = response.status_code, response.json() if response.content else None
            timings[label].append((perf_counter() - start) * 1000)
            outcomes[label] = status
            if status != expected:
                print(f"{label}: expected {expected}, got {status}", flush=True)
            assert status == expected, label
            return data

        key = (owner["tenant"], "data-intelligence")
        db.execute("delete from access.application_entitlements where tenant_id=%s and application=%s", key)
        request("disabled", "GET", "data-intelligence/connection", 403)
        db.execute("insert into access.application_entitlements values(%s,%s)", key)
        request("personal", "GET", "data-intelligence/connection", 403, actor=personal)
        request("cross_tenant", "GET", "data-intelligence/connection", 403, auth=headers(other, owner["tenant"]))
        request("register", "POST", "data-intelligence/connection", 201)
        request("reset_credential", "DELETE", "data-intelligence/credential", 204)
        request("unlinked", "POST", "data-intelligence/read", 409, json_data={"operation": "search"})
        request("link", "PUT", "data-intelligence/credential", 204, json_data={"token": source_token})
        stored = db.execute(
            "select ciphertext from integrations.metadata_credentials where tenant_id=%s", (owner["tenant"],)
        ).fetchone()[0]
        assert source_token.encode() not in stored
        tables = request("catalog", "POST", "data-intelligence/read", json_data={"query": "pump_readings"})
        pump = next(row for row in tables["items"] if row["name"] == "pump_readings")
        detail = request("schema", "POST", "data-intelligence/read", json_data={"operation": "entity", "id": pump["id"]})
        assert len(detail["columns"]) == 3
        second = request("catalog", "POST", "data-intelligence/read", json_data={"query": "pressure_readings"})
        assert any(row["name"] == "pressure_readings" for row in second["items"])
        assert pump["citation"]["href"].startswith("/workspace/data-intelligence/catalog?")
        target = {"id": pump["id"]}
        for _ in range(8):
            request("catalog", "POST", "data-intelligence/read", json_data={"query": "pump_readings"})
        lineage = request("lineage", "POST", "data-intelligence/read", json_data={"operation": "lineage", **target})
        print(f"Live lineage nodes={len(lineage['nodes'])} edges={len(lineage['edges'])}", flush=True)
        quality = request("quality", "POST", "data-intelligence/read", json_data={"operation": "quality", **target})
        print(f"Live quality rows={quality['profile'].get('rowCount')} checks={len(quality['tests'])}", flush=True)
        answer = request("assistant", "POST", "data-intelligence/ask", json_data={
            "question": "What is the description?", "target": pump["id"],
        })
        assert answer["citations"][0]["href"] == pump["citation"]["href"]
        grant = request("mcp_grant", "POST", "integrations/mcp/grants", 201, json_data={
            "tools": ["metadata_search", "metadata_lineage", "metadata_quality"],
        })
        mcp = {"Authorization": "Bearer " + grant["token"]}
        assert {item["name"] for item in request("mcp_discovery", "POST", "integrations/mcp/dispatch", auth=mcp, json_data={})["tools"]} == {
            "metadata_search", "metadata_lineage", "metadata_quality",
        }
        request("mcp_execute", "POST", "integrations/mcp/dispatch", auth=mcp, json_data={
            "tool": "metadata_search", "arguments": {"query": "pump_readings"},
        })
        request("mcp_other_tool", "POST", "integrations/mcp/dispatch", 403, auth=mcp, json_data={
            "tool": "search", "arguments": {"query": "pump"},
        })
        request("unlink", "DELETE", "data-intelligence/credential", 204)
        request("mcp_unlinked", "POST", "integrations/mcp/dispatch", 409, auth=mcp, json_data={
            "tool": "metadata_search", "arguments": {"query": "pump_readings"},
        })
        request("relink", "PUT", "data-intelligence/credential", 204, json_data={"token": source_token})
        db.execute("delete from access.application_entitlements where tenant_id=%s and application=%s", key)
        request("revoked_entitlement", "POST", "data-intelligence/read", 403, json_data={"operation": "search"})
        request("mcp_revoked_entitlement", "POST", "integrations/mcp/dispatch", 403, auth=mcp, json_data={
            "tool": "metadata_search", "arguments": {"query": "pump_readings"},
        })
        db.execute("insert into access.application_entitlements values(%s,%s)", key)
        (ROOT / "live-evidence.json").write_text(json.dumps({
            "http_status": outcomes,
            "latency_ms": {label: {"samples": len(values), "median": round(median(values), 1), "max": round(max(values), 1)}
                           for label, values in timings.items()},
            "quality": {"row_count": quality["profile"].get("rowCount"),
                        "test_statuses": [row["latest"].get("testCaseStatus") or row.get("testCaseStatus") for row in quality["tests"]]},
            "lineage": {"nodes": len(lineage["nodes"]), "edges": len(lineage["edges"]),
                        "column_mappings": sum(len(edge["columns"]) for edge in lineage["edges"])},
        }, indent=2))
    print("Live authorization and metadata verification completed.")


if __name__ == "__main__":
    verify()
