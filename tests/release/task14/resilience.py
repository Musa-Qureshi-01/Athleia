"""Verify adapter outage isolation and recovery against the disposable Compose stack."""

import json
from pathlib import Path
import subprocess
from time import sleep
from uuid import uuid4

import httpx

ROOT = Path("tmp/task14")
CONTAINER = "axios-data-intelligence-1"


def main():
    identity = subprocess.run(
        ["docker", "inspect", "--format",
         '{{index .Config.Labels "com.docker.compose.project"}}/{{index .Config.Labels "com.docker.compose.service"}}',
         CONTAINER], capture_output=True, text=True, check=True, timeout=10,
    ).stdout.strip()
    assert identity == "axios/data-intelligence"
    actor = json.loads((ROOT / "capacity" / "actors.json").read_text())[0]
    with httpx.Client(base_url="http://127.0.0.1:58081/api/v1", trust_env=False, timeout=10, headers={
        "Authorization": "Bearer " + actor["token"], "X-Axios-Realm": actor["realm"],
        "X-Workspace-Selection": actor["tenant"],
    }) as api:
        before = api.post("data-intelligence/read", json={"query": "pump_readings"})
        before.raise_for_status()
        subprocess.run(["docker", "stop", CONTAINER], check=True, capture_output=True, timeout=20)
        try:
            failed = api.post("data-intelligence/read", json={"query": "pump_readings"})
            search = api.post("retrieve/search", headers={"Idempotency-Key": str(uuid4())}, json={
                "query": "Pump P-101 inspection", "search_type": "HYBRID", "top_k": 5,
            })
            assert failed.status_code == 503
            assert search.status_code == 200, f"Knowledge Search returned {search.status_code}"
            assert any(hit["document_id"] == actor["document"] for hit in search.json()["data"]["results"])
        finally:
            subprocess.run(["docker", "start", CONTAINER], check=True, capture_output=True, timeout=20)
        for _ in range(16):
            recovered = api.post("data-intelligence/read", json={"query": "pump_readings"})
            if recovered.is_success:
                break
            sleep(1)
        recovered.raise_for_status()
        assert recovered.json()["items"]
    (ROOT / "outage-evidence.json").write_text(json.dumps({
        "catalog_before": before.status_code,
        "catalog_while_adapter_stopped": failed.status_code,
        "knowledge_search_while_adapter_stopped": search.status_code,
        "catalog_after_restart": recovered.status_code,
    }, indent=2))


if __name__ == "__main__":
    main()
