"""Local Task 13 fixture. The production image never imports this module."""

import asyncio
from collections import deque
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
import json
import os
from pathlib import Path
import secrets
from types import SimpleNamespace
from uuid import NAMESPACE_URL, uuid4, uuid5

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa
import httpx
import jwt
import psycopg
from psycopg import sql
from psycopg.conninfo import conninfo_to_dict


ISSUER = "https://axios-task13.invalid"
CLIENTS = {
    "organizational": "client_CapacityOrg",
    "evaluation": "client_CapacityPersonal",
}
ORIGIN = "http://127.0.0.1:58081"
ROOT = Path(os.getenv("AXIOS_CAPACITY_ROOT", "tmp/task13"))


def prepare():
    dsn = (ROOT / "admin-dsn").read_text().strip()
    conn = conninfo_to_dict(dsn)
    if (conn.get("host"), conn.get("port"), conn.get("dbname")) != (
        "127.0.0.1",
        "56423",
        "axios_capacity",
    ):
        raise RuntimeError("Capacity seed requires the disposable loopback database")
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    (ROOT / "fixture-public.pem").write_bytes(
        key.public_key().public_bytes(
            serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo
        )
    )
    credentials = {
        name: secrets.token_hex(24) for name in ("runtime", "worker", "monitor")
    }
    expiry = datetime.now(timezone.utc) + timedelta(hours=3)
    actors = []
    with psycopg.connect(dsn) as db:
        if db.execute("select count(*) from identity.principals").fetchone()[0]:
            raise RuntimeError("Capacity seed requires an empty migrated fixture")
        for name, group in (
            ("runtime", "axios_runtime"),
            ("worker", "axios_index_worker"),
            ("monitor", "axios_knowledge_monitor"),
        ):
            db.execute(
                sql.SQL("create role {} login password {} in role {}").format(
                    sql.Identifier("capacity_" + name),
                    sql.Literal(credentials[name]),
                    sql.Identifier(group),
                )
            )
        db.execute("select set_config('axios.request', %s, true)", (str(uuid4()),))
        for realm, client in CLIENTS.items():
            tenant = organization = None
            for index in range(100):
                subject = f"capacity-{realm}-{index}"
                sid = str(uuid4())
                principal = db.execute(
                    "select identity.bind_session(%s,%s,%s,%s,%s,%s)",
                    (realm, ISSUER, subject, f"{subject}@example.test", sid, expiry),
                ).fetchone()[0]
                is_owner = realm == "organizational" and index % 5 == 0
                if is_owner:
                    tenant = db.execute(
                        "select organizations.provision(%s,%s)",
                        (f"Capacity group {index // 5}", uuid4()),
                    ).fetchone()[0]
                    organization = db.execute(
                        "select organization_id from tenancy.tenants where id=%s",
                        (tenant,),
                    ).fetchone()[0]
                elif realm == "organizational":
                    db.execute(
                        "insert into organizations.memberships(organization_id,principal_id,role) values(%s,%s,'member')",
                        (organization, principal),
                    )
                else:
                    tenant = db.execute("select tenancy.selected()").fetchone()[0]
                actors.append(
                    {
                        "realm": realm,
                        "tenant": str(tenant),
                        "owner": is_owner,
                        "token": jwt.encode(
                            {
                                "client_id": client,
                                "iss": ISSUER,
                                "sub": subject,
                                "sid": sid,
                                "exp": expiry,
                            },
                            key,
                            algorithm="RS256",
                        ),
                    }
                )
    env = [
        "ENVIRONMENT=staging",
        "DEBUG=false",
        f"AXIOS_CONSOLE_ORIGINS={ORIGIN}",
        "AXIOS_REDIS_URL=redis://host.docker.internal:56422/0",
        "AXIOS_DB_POOL_MAX=12",
        "AXIOS_OBJECT_BACKEND=local",
        "AXIOS_OBJECT_BUCKET=capacity",
        "AXIOS_PRIVATE_OBJECT_ROOT=/fixture-objects",
        "AXIOS_KNOWLEDGE_MODEL_URL=http://127.0.0.1:18089",
        "AXIOS_KNOWLEDGE_MODEL=local-fixture",
        "WORKOS_ORGANIZATIONAL_CLIENT_ID=client_CapacityOrg",
        "WORKOS_EVOLUTION_CLIENT_ID=client_CapacityPersonal",
        "OTEL_EXPORTER_OTLP_TRACES_ENDPOINT=http://tempo:4318/v1/traces",
        "OTEL_EXPORTER_OTLP_LOGS_ENDPOINT=http://loki:3100/otlp/v1/logs",
    ]
    monitor_key = secrets.token_hex(24)
    for name, variable in (
        ("runtime", "AXIOS_RUNTIME_DSN"),
        ("monitor", "AXIOS_KNOWLEDGE_MONITOR_DSN"),
    ):
        env.append(
            f"{variable}=postgresql://capacity_{name}:{credentials[name]}@host.docker.internal:56423/axios_capacity"
        )
    env.append(f"AXIOS_OPERATOR_KEY={monitor_key}")
    (ROOT / "gateway.env").write_text("\n".join(env) + "\n")
    (ROOT / "metrics-operator").write_text(monitor_key)
    (ROOT / "grafana-password").write_text(secrets.token_hex(24))
    (ROOT / "worker-dsn").write_text(
        f"postgresql://capacity_worker:{credentials['worker']}@127.0.0.1:56423/axios_capacity"
    )
    (ROOT / "actors.json").write_text(json.dumps(actors))


def upload_corpus():
    actors = json.loads((ROOT / "actors.json").read_text())
    seeds = [
        actor for actor in actors if actor["owner"] or actor["realm"] == "evaluation"
    ]

    def upload(actor):
        body = b"Pump P-101 requires inspection every 30 days. Review seal pressure and temperature before service."
        from hashlib import sha256

        headers = {
            "Authorization": f"Bearer {actor['token']}",
            "X-Axios-Realm": actor["realm"],
        }
        with httpx.Client(
            base_url=ORIGIN, headers=headers, timeout=15, trust_env=False
        ) as client:
            receipt = (
                client.post(
                    "/api/v1/ingest/uploads",
                    json={
                        "filename": "pump.txt",
                        "title": "Pump capacity fixture",
                        "visibility": "workspace" if actor["owner"] else "private",
                        "size": len(body),
                        "sha256": sha256(body).hexdigest(),
                        "request_key": str(
                            uuid5(NAMESPACE_URL, "capacity:" + actor["tenant"])
                        ),
                    },
                )
                .raise_for_status()
                .json()
            )
            client.put(
                f"/api/v1/ingest/uploads/{receipt['version_id']}/content", content=body
            ).raise_for_status()
        return actor["tenant"], receipt["document_id"]

    with ThreadPoolExecutor(max_workers=4) as executor:
        documents = dict(executor.map(upload, seeds))
    for actor in actors:
        actor["document"] = documents[actor["tenant"]]
    (ROOT / "actors.json").write_text(json.dumps(actors))
    print(f"Seeded {len(documents)} tenant-scoped source documents")


def run_fixture_gateway():
    if (
        os.getenv("ENVIRONMENT") != "staging"
        or os.getenv("WORKOS_ORGANIZATIONAL_CLIENT_ID") != CLIENTS["organizational"]
    ):
        raise RuntimeError(
            "Refusing to boot the capacity-only gateway outside its fixture"
        )
    from fastapi import FastAPI
    from shared.auth.foundation import provider
    import uvicorn

    key = serialization.load_pem_public_key(Path("/fixture-public.pem").read_bytes())

    class FixtureSigningKeys:
        def get_signing_key_from_jwt(self, token):
            return SimpleNamespace(key=key)

    provider.trust = lambda client: (ISSUER, FixtureSigningKeys())
    model = FastAPI()
    loop_lag = deque(maxlen=36000)

    async def sample_event_loop():
        clock = asyncio.get_running_loop().time
        while True:
            started = clock()
            await asyncio.sleep(0.1)
            loop_lag.append(round(max(0, clock() - started - 0.1) * 1000, 3))

    @model.get("/fixture/lag")
    async def lag():
        values = sorted(loop_lag)
        return {"samples": len(values), "p95_ms": values[int((len(values) - 1) * .95)] if values else 0}

    @model.post("/api/chat")
    async def complete():
        await asyncio.sleep(0.25)
        return {
            "message": {"content": "Inspect the fixture pump every 30 days."},
            "usage": {"input_tokens": 120, "output_tokens": 12},
        }

    async def serve():
        from app.main import app

        internal = uvicorn.Server(
            uvicorn.Config(model, host="127.0.0.1", port=18089, access_log=False)
        )
        internal.capture_signals = lambda: __import__("contextlib").nullcontext()
        task = asyncio.create_task(internal.serve())
        observer = asyncio.create_task(sample_event_loop())
        try:
            gateway = uvicorn.Server(
                uvicorn.Config(
                    app,
                    host="0.0.0.0",
                    port=8000,
                    access_log=False,
                    limit_concurrency=128,
                    timeout_graceful_shutdown=35,
                )
            )
            await gateway.serve()
        finally:
            observer.cancel()
            internal.should_exit = True
            await task

    asyncio.run(serve())


if __name__ == "__main__":
    import sys

    {"prepare": prepare, "seed": upload_corpus, "gateway": run_fixture_gateway}[
        sys.argv[1]
    ]()
