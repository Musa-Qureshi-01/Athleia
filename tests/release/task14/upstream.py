"""Probe the native OM MCP interface and verify upstream token revocation."""

import json
from pathlib import Path

import httpx

ROOT = Path("tmp/task14")


def jsonrpc(response):
    if "text/event-stream" in response.headers.get("content-type", ""):
        return next((json.loads(line[5:]) for line in response.text.splitlines() if line.startswith("data:")), {})
    return response.json()


def verify():
    token = (ROOT / "om-reader-token").read_text().strip()
    options = dict(line.split("=", 1) for line in (ROOT / "metadata.env").read_text().splitlines())
    tenant = json.loads((ROOT / "capacity" / "actors.json").read_text())[0]["tenant"]
    headers = {"Authorization": "Bearer " + token}
    evidence = {}
    with httpx.Client(base_url="http://127.0.0.1:5855", trust_env=False, headers=headers, timeout=8) as api:
        catalog = api.get("/api/v1/search/query", params={"index": "table_search_index", "q": "pump_readings", "size": 5})
        evidence["catalog_after_dependency_restart"] = catalog.status_code
        if catalog.is_success:
            evidence["persistent_catalog_matches"] = len(catalog.json().get("hits", {}).get("hits", []))
        glossary = api.get("/api/v1/search/query", params={"index": "glossary_term_search_index", "q": "vibration", "size": 5})
        evidence["glossary_status"] = glossary.status_code
        if glossary.is_success:
            evidence["glossary_matches"] = len(glossary.json().get("hits", {}).get("hits", []))
        native = {"Accept": "application/json, text/event-stream"}
        initialized = api.post("/mcp", headers=native, json={
            "jsonrpc": "2.0", "id": 1, "method": "initialize",
            "params": {"protocolVersion": "2025-06-18", "capabilities": {},
                       "clientInfo": {"name": "axios-metadata-verification", "version": "1"}},
        })
        evidence["native_mcp_initialize"] = initialized.status_code
        if initialized.is_success:
            negotiated = jsonrpc(initialized).get("result") or {}
            if negotiated.get("protocolVersion"):
                native["MCP-Protocol-Version"] = negotiated["protocolVersion"]
                if session := initialized.headers.get("Mcp-Session-Id"):
                    native["Mcp-Session-Id"] = session
                api.post("/mcp", headers=native, json={"jsonrpc": "2.0", "method": "notifications/initialized"})
                tools = api.post("/mcp", headers=native, json={"jsonrpc": "2.0", "id": 2, "method": "tools/list"})
                evidence["native_mcp_tools_list"] = tools.status_code
                if tools.is_success:
                    evidence["native_mcp_tool_count"] = len(jsonrpc(tools).get("result", {}).get("tools", []))
        logout = api.post("/api/v1/users/logout", json={"username": "capacity-organizational-0", "token": token})
        evidence["source_logout"] = logout.status_code
        evidence["source_identity_after_logout"] = api.get("/api/v1/users/loggedInUser").status_code
    denied = httpx.post(
        "http://127.0.0.1:5854/internal/metadata/read",
        headers={"X-Axios-Service": options["AXIOS_SERVICE_KEY_METADATA"]},
        json={"tenant": tenant, "email": "capacity-organizational-0@example.test",
              "token": token, "query": {"query": "pump_readings"}},
        trust_env=False, timeout=8,
    )
    evidence["adapter_after_source_logout"] = denied.status_code
    (ROOT / "upstream-evidence.json").write_text(json.dumps(evidence, indent=2))
    print(json.dumps(evidence))


if __name__ == "__main__":
    verify()
