"""Link the known SQL view and record a measured fixture table profile in OpenMetadata."""

import json
from pathlib import Path
import subprocess
from time import time

import httpx

ROOT = Path("tmp/task14")


def main():
    token = (ROOT / "om-admin-token").read_text().strip()
    table = "axios_plant.plant_fixture.public.pump_readings"
    view = "axios_plant.plant_fixture.public.pump_average"
    count = int(subprocess.run(
        ["docker", "exec", "axios-om-fixture-postgres-1", "psql", "-U", "fixture_ingest",
         "-d", "plant_fixture", "-Atqc", "select count(*) from public.pump_readings"],
        check=True, capture_output=True, text=True, timeout=10,
    ).stdout)
    with httpx.Client(
        base_url="http://127.0.0.1:5855/api/v1",
        headers={"Authorization": f"Bearer {token}"}, trust_env=False, timeout=10,
    ) as api:
        def request(method, path, payload=None):
            response = api.request(method, path, json=payload)
            if not response.is_success:
                print(path, response.status_code, response.text[:220])
            response.raise_for_status()
            return response.json() if response.content else None

        source = request("GET", "tables/name/" + table)
        target = request("GET", "tables/name/" + view)
        request("PUT", "lineage", {"edge": {
            "fromEntity": {"id": source["id"], "type": "table"},
            "toEntity": {"id": target["id"], "type": "table"},
            "lineageDetails": {"columnsLineage": [
                {"fromColumns": [table + ".vibration_mm_s"], "toColumn": view + ".average_vibration"},
            ]},
        }})
        request("PUT", f"tables/{source['id']}/tableProfile", {"tableProfile": {
            "timestamp": int(time() * 1000), "rowCount": count, "columnCount": len(source["columns"]),
        }})
        glossary = request("PUT", "glossaries", {"name": "Axios Fixture Glossary", "description": "Synthetic operations terminology."})
        request("PUT", "glossaryTerms", {
            "name": "Pump vibration", "description": "Measured vibration velocity in millimetres per second.",
            "glossary": glossary["fullyQualifiedName"],
        })
        read = request("GET", f"lineage/table/{source['id']}")
        (ROOT / "native-annotation.json").write_text(json.dumps({
            "measured_postgres_rows": count,
            "view_edges": len(read.get("upstreamEdges", [])) + len(read.get("downstreamEdges", [])),
        }))
    print("Stored measured profile, reviewed view lineage and fixture glossary term.")


if __name__ == "__main__":
    main()
