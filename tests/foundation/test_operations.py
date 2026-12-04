from datetime import datetime, timedelta, timezone
from pathlib import Path
from types import SimpleNamespace
from uuid import uuid4

from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient
import psycopg
import pytest

from shared.auth.foundation.store import context, transaction
from shared.operations import routes
from shared.operations.analysis import assess


def test_explainable_outlier_and_flat_baseline():
    assert assess([1, 2, 3] * 4 + [50])["assessment"] == "anomaly"
    assert assess([1, 2, 3] * 4 + [2])["assessment"] == "within_baseline"
    assert assess([2] * 13)["score"] is None


@pytest.fixture
def operations_db(knowledge_db, accounts):
    with psycopg.connect(knowledge_db[0], autocommit=True) as db:
        for migration in sorted(Path("database/migrations").glob("010_*.sql")):
            db.execute(migration.read_text(encoding="utf8"))
    with transaction() as db:
        ctx = context(db, accounts["owner"][0])
    t, w = ctx["tenant_id"], ctx["workspace_id"]
    with psycopg.connect(knowledge_db[0]) as db:
        db.execute(
            "select set_config('axios.principal',%s,true),set_config('axios.tenant',%s,true),set_config('axios.workspace',%s,true),set_config('axios.request',%s,true)",
            tuple(map(str, (ctx["user_id"], t, w, uuid4()))),
        )
        version = db.execute(
            "select knowledge.begin_upload(%s,null,null,'Runbook','private','pump.txt',4,%s,'local','fixture')",
            (uuid4(), "a" * 64),
        ).fetchone()[0]
        generation = uuid4()
        chunk = db.execute(
            """insert into knowledge.chunks(tenant_id,workspace_id,version_id,generation,ordinal,page,start_offset,content,section,identifiers,model_id,embedding)
            values(%s,%s,%s,%s,0,1,0,'TEST-09','Runbook',array['TEST-09'],'axios-hash-v1',array_fill(0::real,array[384])) returning id""",
            (t, w, version, generation),
        ).fetchone()[0]
        db.execute(
            "update knowledge.versions set state='indexed',active_generation=%s where id=%s",
            (generation, version),
        )
        db.execute(
            "update knowledge.documents set active_version=%s where id=(select document_id from knowledge.versions where id=%s)",
            (version, version),
        )
        mention = db.execute(
            "insert into knowledge.entities(tenant_id,workspace_id,evidence,kind,name) values(%s,%s,%s,'identifier','TEST-09') returning id",
            (t, w, chunk),
        ).fetchone()[0]
        asset = db.execute(
            "select assets.resolve_mention(%s,'site-test','TEST-09')", (mention,)
        ).fetchone()[0]
    return knowledge_db[0], asset, chunk, version


def req(accounts, role):
    return SimpleNamespace(
        state=SimpleNamespace(session=accounts[role][0], audit_id=uuid4()), headers={}
    )


def test_operations_end_to_end(accounts, operations_db, monkeypatch):
    dsn, asset, chunk, version = operations_db
    owner = req(accounts, "owner")
    other = req(accounts, "other")
    viewer = req(accounts, "viewer")
    personal = req(accounts, "personal")
    assert routes.assets(owner)[0]["id"] == asset
    assert not routes.assets(other)
    assert routes.asset_profile(owner, asset)["sources"][0]["chunk_id"] == chunk

    payload = routes.Channel(asset_id=asset, sensor_key="vibration", unit="mm/s")
    channel = routes.add_channel(owner, payload)["id"]
    assert routes.add_channel(owner, payload)["id"] == channel
    for request in (other, viewer, personal):
        with pytest.raises(HTTPException) as forbidden:
            routes.add_channel(request, payload)
        assert forbidden.value.status_code == 403
    check = routes.Analyze(request_id=uuid4(), channel_id=channel, origin="simulated")
    with pytest.raises(HTTPException) as missing:
        routes.analyze(owner, check)
    assert missing.value.status_code == 422

    observations = routes.Observations(
        events=[
            routes.Observation(
                source_event_key=f"event-{i}",
                origin="simulated",
                observed_at=datetime.now(timezone.utc) - timedelta(minutes=14 - i),
                value=value,
            )
            for i, value in enumerate([1, 2, 3] * 4 + [50])
        ]
    )
    result = routes.add_observations(owner, channel, observations)
    assert routes.add_observations(owner, channel, observations) == result
    with pytest.raises(HTTPException) as conflict:
        routes.add_observations(
            owner,
            channel,
            observations.model_copy(
                update={
                    "events": [observations.events[0].model_copy(update={"value": 99})]
                }
            ),
        )
    assert conflict.value.status_code == 409
    assert len(routes.observations(owner, channel, "simulated")) == 13
    assert routes.observations(owner, channel, "live") == []
    analysis = routes.analyze(owner, check)
    assert analysis["assessment"] == "anomaly"
    assert analysis["observation_ids"] == result["observation_ids"]
    assert analysis["trend_per_hour"] > 0
    assert routes.analyze(owner, check)["id"] == analysis["id"]
    assert routes.maintenance_assessments(other, channel) == []

    requirement = routes.Requirement(
        requirement_key="TEST-09",
        revision="1",
        title="Fixture",
        checklist="Review source",
        kind="control",
        source_reference="Fixture procedure",
    )
    with pytest.raises(HTTPException) as forbidden:
        routes.add_requirement(req(accounts, "member"), requirement)
    assert forbidden.value.status_code == 403
    rule = routes.add_requirement(owner, requirement)
    assert not routes.requirements(other)
    assert not routes.requirements(personal)
    gap = routes.add_assessment(
        owner, routes.Assessment(request_id=uuid4(), requirement_id=rule["id"])
    )
    review = routes.Review(
        expected_revision=0, outcome="accepted", note="Evidence reviewed"
    )
    with pytest.raises(HTTPException) as missing:
        routes.review(owner, gap["id"], review)
    assert missing.value.status_code == 422
    item = routes.add_assessment(
        owner,
        routes.Assessment(
            request_id=uuid4(),
            requirement_id=rule["id"],
            asset_id=asset,
            chunk_id=chunk,
        ),
    )
    assert routes.review(owner, item["id"], review)["revision"] == 1
    with pytest.raises(HTTPException) as stale:
        routes.review(owner, item["id"], review)
    assert stale.value.status_code == 409
    found = {row["id"]: row for row in routes.compliance_assessments(owner)}
    assert found[item["id"]]["document_name"] == "Runbook"
    report = routes.assessment_report(owner, item["id"])
    assert report["assessment"]["chunk_id"] == chunk
    assert report["assessment"]["source_excerpt"] == "TEST-09"
    assert not routes.compliance_assessments(other)
    from app.policy import authority

    app = FastAPI()
    app.add_middleware(authority.Authority)
    app.include_router(routes.router)
    monkeypatch.setattr(authority.limits, "enforce", lambda *_: None)
    monkeypatch.setattr(
        authority.provider,
        "authenticate",
        lambda request: accounts[request.headers["test-role"]][0],
    )
    with TestClient(app) as client:
        asset_url = f"/api/v1/maintenance/assets/{asset}"
        reply = client.get(asset_url, headers={"test-role": "owner"})
        assert reply.status_code == 200, reply.text
        assert client.get(asset_url, headers={"test-role": "other"}).status_code == 404
        assert (
            client.get(asset_url, headers={"test-role": "personal"}).status_code == 403
        )
        assert (
            client.post(
                "/api/v1/maintenance/actuate", headers={"test-role": "owner"}
            ).status_code
            == 404
        )
        assert (
            client.post(
                f"{asset_url}/events", headers={"test-role": "viewer"}, json={}
            ).status_code
            == 403
        )
    with psycopg.connect(dsn) as db:
        db.execute(
            "update knowledge.documents set active_version=null where active_version=%s",
            (version,),
        )
    assert not routes.assets(owner)
    assert [row["id"] for row in routes.compliance_assessments(owner)] == [gap["id"]]
    with pytest.raises(HTTPException) as revoked:
        routes.assessment_report(owner, item["id"])
    assert revoked.value.status_code == 404
    with psycopg.connect(dsn, autocommit=True) as db:
        db.execute(
            Path("database/rollback/010_01_operations.sql").read_text(encoding="utf8")
        )
        assert db.execute(
            "select to_regclass('telemetry.observations')"
        ).fetchone() == (None,)
        assert db.execute(
            "select has_schema_privilege('axios_runtime','telemetry_task09_saved','usage')"
        ).fetchone() == (False,)
        assert db.execute(
            "select count(*) from telemetry_task09_saved.observations"
        ).fetchone() == (13,)
        db.execute(
            Path("database/rollback/restore_010_operations.sql").read_text(
                encoding="utf8"
            )
        )
        assert db.execute("select count(*) from telemetry.observations").fetchone() == (
            13,
        )
