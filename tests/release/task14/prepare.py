"""Prepare read-only connector workflows and a non-admin user on the disposable OM instance."""

import base64
from copy import deepcopy
import json
import os
from pathlib import Path
import secrets

import httpx
import yaml

ROOT = Path("tmp/task14")
BASE = "http://127.0.0.1:5855/api/v1"
EMAIL = "capacity-organizational-0@example.test"


def main():
    options = dict(line.split("=", 1) for line in (ROOT / "metadata.env").read_text().splitlines())
    admin = (ROOT / "om-admin-token").read_text().strip()
    password_file = ROOT / "om-reader-password"
    if not password_file.exists():
        password_file.write_text("Ax!4" + secrets.token_hex(14))
    password = password_file.read_text().strip()
    with httpx.Client(base_url=BASE, timeout=10, trust_env=False) as client:
        admin_header = {"Authorization": f"Bearer {admin}"}
        name = EMAIL.split("@")[0]
        existing = client.get(f"users/name/{name}", headers=admin_header)
        if existing.status_code == 404:
            response = client.post("users", headers=admin_header, json={
                "name": name, "email": EMAIL, "isAdmin": False, "isBot": False,
                "createPasswordType": "ADMIN_CREATE", "password": password, "confirmPassword": password,
            })
            response.raise_for_status()
        else:
            existing.raise_for_status()
        login = client.post("users/login", json={
            "email": EMAIL, "password": base64.b64encode(password.encode()).decode(),
        })
        login.raise_for_status()
        (ROOT / "om-reader-token").write_text(login.json()["accessToken"])
    (ROOT / "workflows").mkdir(exist_ok=True)
    for connector, host, service, database, schema, port in (
        ("Postgres", "om-fixture-postgres", "axios_plant", "plant_fixture", "public", 5432),
        ("Clickhouse", "om-fixture-clickhouse", "axios_telemetry", None, "telemetry_fixture", 8123),
    ):
        connection = {
            "type": connector, "username": "fixture_ingest", "hostPort": f"{host}:{port}",
        }
        if database:
            connection["database"] = database
            connection["authType"] = {"password": options["AXIOS_OM_DB_PASSWORD"]}
        else:
            connection["password"] = options["AXIOS_OM_DB_PASSWORD"]
            connection["scheme"] = "clickhouse+http"
        profile = {
            "source": {
                "type": connector.lower(), "serviceName": service,
                "serviceConnection": {"config": connection},
                "sourceConfig": {"config": {
                    "type": "DatabaseMetadata", "includeTables": True, "includeViews": True,
                    "schemaFilterPattern": {"includes": [f"^{schema}$"]},
                }},
            },
            "sink": {"type": "metadata-rest", "config": {}},
            "workflowConfig": {"openMetadataServerConfig": {
                "hostPort": "http://om-server:8585/api", "authProvider": "openmetadata",
                "securityConfig": {"jwtToken": admin},
            }},
        }
        (ROOT / "workflows" / f"{connector.lower()}.yaml").write_text(yaml.safe_dump(profile))
        if connector == "Postgres":
            quality_connection = deepcopy(connection)
            if credential_file := os.getenv("AXIOS_OM_QUALITY_CREDENTIAL_FILE"):
                quality_credential = json.loads(Path(credential_file).read_text(encoding="utf-8"))
                quality_connection.update(
                    username=quality_credential["username"],
                    authType={"password": quality_credential["password"]},
                )
            profiler = deepcopy(profile)
            profiler["source"]["sourceConfig"]["config"] = {
                "type": "Profiler", "threadCount": 1,
                "schemaFilterPattern": {"includes": ["^public$"]},
                "tableFilterPattern": {"includes": ["^pump_readings$"]},
            }
            profiler["processor"] = {"type": "orm-profiler", "config": {}}
            (ROOT / "workflows" / "profile.yaml").write_text(yaml.safe_dump(profiler))
            checks = {
                "source": {
                    "type": "TestSuite", "serviceName": "axios_plant",
                    "sourceConfig": {"config": {
                        "type": "TestSuite",
                        "entityFullyQualifiedName": "axios_plant.plant_fixture.public.pump_readings",
                        "serviceConnections": [{
                            "serviceName": service,
                            "serviceConnection": {"config": quality_connection},
                        }],
                    }},
                },
                "processor": {"type": "orm-test-runner", "config": {"testCases": [
                    {"name": name, "testDefinitionName": "tableRowCountToEqual",
                     "parameterValues": [{"name": "value", "value": str(expected)}]}
                    for name, expected in (("fixture_expected_rows", 3), ("fixture_failure_example", 999))
                ]}},
                "sink": profile["sink"],
                "workflowConfig": profile["workflowConfig"],
            }
            (ROOT / "workflows" / "quality.yaml").write_text(yaml.safe_dump(checks))
    print("Prepared PostgreSQL and ClickHouse workflows and a same-email non-admin credential.")


if __name__ == "__main__":
    main()
