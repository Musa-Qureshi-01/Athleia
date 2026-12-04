from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import smtplib
from types import SimpleNamespace
from uuid import uuid4

from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient
import psycopg
from psycopg.rows import dict_row
import pytest

from app.policy import authority
from shared.auth.foundation.store import context, transaction
from shared.workspace_services import delivery, issues, notifications, rtc, voice
from shared.integrations import routes


@pytest.fixture(scope="session")
def workspace_cluster(knowledge_db):
    with psycopg.connect(knowledge_db[0], autocommit=True) as db:
        for domain, prefix in [
            ("maintenance", "010"),
            ("integrations", "011"),
            ("voice", "012"),
        ]:
            if (
                db.execute("select to_regnamespace(%s)", (domain,)).fetchone()[0]
                is None
            ):
                for path in sorted(Path("database/migrations").glob(prefix + "_*.sql")):
                    db.execute(path.read_text(encoding="utf8"))
    return knowledge_db


def actor(accounts, name):
    return SimpleNamespace(
        state=SimpleNamespace(session=accounts[name][0], audit_id=uuid4()),
        headers={},
        url=SimpleNamespace(path="/api/v1/voice/sessions"),
    )


def test_scoped_issue_lifecycle_and_inbox(workspace_cluster, accounts):
    owner, member, other, personal = (
        actor(accounts, name) for name in ("owner", "member", "other", "personal")
    )
    draft = issues.Issue(title="Inspect gearbox housing", request_key=uuid4())
    ticket = issues.open_issue(owner, draft)
    key = ticket["id"]
    assert issues.open_issue(owner, draft)["id"] == key
    for request in (other, personal):
        with pytest.raises(HTTPException) as denied:
            issues.inspect(request, key)
        assert denied.value.status_code == 404
    with pytest.raises(HTTPException) as denied:
        issues.update(
            owner,
            key,
            issues.Update(expected_revision=0, assignee=accounts["other"][1]),
        )
    assert denied.value.status_code == 422
    with pytest.raises(HTTPException) as denied:
        issues.update(owner, key, issues.Update(expected_revision=0, status="resolved"))
    assert denied.value.status_code == 422
    member_id = accounts["member"][1]
    assigned = issues.update(
        owner, key, issues.Update(expected_revision=0, assignee=member_id)
    )
    assert assigned["revision"] == 1
    inbox = notifications.inbox(member, True, 100)
    item = next(item for item in inbox["notifications"] if item["subject_id"] == key)
    assert item["kind"] == "assignment"
    with pytest.raises(HTTPException) as denied:
        notifications.mark_read(other, item["id"])
    assert denied.value.status_code == 404
    read = notifications.mark_read(member, item["id"])
    assert notifications.mark_read(member, item["id"]) == read

    def advance(_):
        try:
            return issues.update(
                member, key, issues.Update(expected_revision=1, status="in_progress")
            )["revision"]
        except HTTPException as exc:
            return exc.status_code

    with ThreadPoolExecutor(max_workers=2) as executor:
        assert sorted(executor.map(advance, range(2))) == [2, 409]
    for request in (owner, member):
        changed = [
            row
            for row in notifications.inbox(request, True, 100)["notifications"]
            if row["subject_id"] == key and row["kind"] == "ticket_status"
        ]
        assert len(changed) == 1
        assert changed[0]["href"].endswith("?issue=" + str(key))
    assert not any(
        row["subject_id"] == key
        for row in notifications.inbox(other, True, 100)["notifications"]
    )
    note = issues.Comment(body="Checked the drive guard.", request_key=uuid4())
    issues.comment(member, key, note)
    issues.comment(member, key, note)
    view = issues.inspect(owner, key)
    assert len(view["comments"]) == 1
    assert len(view["activity"]) == 4
    assert any(
        item["current_assignee"] == member_id and item["previous_assignee"] is None
        for item in view["activity"]
        if item["kind"] == "updated"
    )

    private = issues.open_issue(
        owner, issues.Issue(title="Private", private=True, request_key=uuid4())
    )
    with pytest.raises(HTTPException) as denied:
        issues.inspect(member, private["id"])
    assert denied.value.status_code == 404
    notifications.preferences(member, notifications.Preferences(muted=["assignment"]))
    try:
        muted = issues.open_issue(
            owner, issues.Issue(title="Quiet assignment", request_key=uuid4())
        )
        issues.update(
            owner, muted["id"], issues.Update(expected_revision=0, assignee=member_id)
        )
        assert all(
            row["subject_id"] != muted["id"]
            for row in notifications.inbox(member, False, 100)["notifications"]
        )
    finally:
        notifications.preferences(member, notifications.Preferences())


def test_issue_workflow_needs_approval_and_replays_receipt(workspace_cluster, accounts):
    owner = actor(accounts, "owner")
    plan = routes.Plan(
        request_id=uuid4(),
        steps=[
            routes.Action(
                tool="create_issue",
                arguments={"title": "Review secured evidence", "priority": "high"},
            )
        ],
    )
    run = routes.create_run(owner, plan)
    waiting = routes.step(owner, run["id"], routes.Resume(step=0))
    assert waiting["state"] == "awaiting_approval"
    assert not issues.list_issues(owner, "Review secured evidence")
    routes.approve(
        owner,
        run["id"],
        routes.Approval(step=0, argument_digest=waiting["argument_digest"]),
    )
    result = routes.step(owner, run["id"], routes.Resume(step=0))
    assert result["state"] == "completed"
    again = routes.step(owner, run["id"], routes.Resume(step=0))
    assert again["receipt"] == result["receipt"]
    assert len(issues.list_issues(owner, "Review secured evidence")) == 1


def test_voice_consent_scope_and_worker_expiry(workspace_cluster, accounts):
    personal, other = actor(accounts, "personal"), actor(accounts, "second")
    assert voice.get_preference(personal)["retain_days"] == 0
    with pytest.raises(HTTPException) as denied:
        voice.start_session(personal)
    assert denied.value.status_code == 409
    voice.set_preference(personal, voice.Preference(retain_days=7))
    saved = voice.start_session(personal)
    assert saved["id"] in [row["id"] for row in voice.sessions(personal)]
    assert voice.transcript(personal, saved["id"])["messages"] == []
    with pytest.raises(HTTPException) as denied:
        voice.transcript(other, saved["id"])
    assert denied.value.status_code == 404
    assert voice.expire(personal, saved["id"]).status_code == 204
    assert saved["id"] not in [row["id"] for row in voice.sessions(personal)]
    with psycopg.connect(workspace_cluster[0]) as db:
        db.execute("set local role axios_index_worker")
        assert db.execute("select voice.prune(20)").fetchone()[0] >= 1
        db.execute("reset role")
        assert db.execute(
            "select not exists(select from knowledge.conversations where id=%s)",
            (saved["conversation_id"],),
        ).fetchone()[0]


def test_gateway_voice_and_issue_guards(workspace_cluster, accounts, monkeypatch):
    app = FastAPI()
    app.add_middleware(authority.Authority)
    for module in (voice, issues, notifications, rtc):
        app.include_router(module.router)
    monkeypatch.setattr(authority.limits, "enforce", lambda *_: None)

    def authenticate(req):
        account = accounts.get(req.headers.get("test-profile"))
        if not account:
            raise HTTPException(401, "Authentication required")
        return account[0]

    monkeypatch.setattr(authority.provider, "authenticate", authenticate)
    monkeypatch.setattr(voice, "service_key", lambda _: "x" * 32)
    with TestClient(app) as client:
        assert client.get("/api/v1/issues").status_code == 401
        assert (
            client.post(
                "/api/v1/issues",
                headers={"test-profile": "viewer"},
                json={"title": "Denied", "request_key": str(uuid4())},
            ).status_code
            == 403
        )
        head = {"test-profile": "personal", "Content-Type": "audio/wav"}
        assert (
            client.post(
                "/api/v1/voice/transcribe",
                headers=head,
                content=b"x" * (voice.AUDIO_LIMIT + 1),
            ).status_code
            == 413
        )
        head["Content-Type"] = "text/plain"
        assert (
            client.post(
                "/api/v1/voice/transcribe", headers=head, content=b"x"
            ).status_code
            == 415
        )
        answer = client.post(
            "/api/v1/voice/answer",
            headers={"test-profile": "second", "Idempotency-Key": str(uuid4())},
            json={"message": "What is the pump seal rating?"},
        )
        assert answer.status_code == 200, answer.text
        assert answer.json()["citations"] == []
        assert answer.json()["model"] == "authorized-excerpts"
        assert voice.sessions(actor(accounts, "second")) == []

        bindings = {}

        def cache(op, room, *args, **kwargs):
            if op == "set":
                assert 0 < kwargs["ex"] <= rtc.TTL
                bindings[room] = args[0]
            else:
                return getattr(bindings, "pop" if op == "delete" else "get")(room, None)

        monkeypatch.setattr(rtc, "cache", cache)
        monkeypatch.setattr(
            rtc,
            "local_voice",
            lambda *args, **kwargs: {"url": "ws://localhost:7880", "token": "fixture"},
        )
        monkeypatch.setattr(rtc, "service_key", lambda _: "x" * 32)
        assert (
            client.post(
                "/api/v1/voice/rtc", headers={"test-profile": "viewer"}, json={}
            ).status_code
            == 403
        )
        opened = client.post(
            "/api/v1/voice/rtc", headers={"test-profile": "second"}, json={}
        )
        assert opened.status_code == 200, opened.text
        path = "/api/v1/voice/rtc/" + opened.json()["room_id"]
        turn = {"message": "What is the seal rating?", "turn_id": str(uuid4())}
        service = {"x-axios-service": "x" * 32}
        assert client.post(path + "/turn", json=turn).status_code == 403
        assert (
            client.post(path + "/turn", headers=service, json=turn).status_code == 200
        )
        assert (
            client.post(path + "/turn", headers=service, json=turn).status_code == 409
        )
        with transaction() as db:
            tenant = context(db, accounts["second"][0])["tenant_id"]
        with psycopg.connect(workspace_cluster[0], autocommit=True) as db:
            saved_limit = db.execute(
                "select query_limit from governance.usage_policies where tenant_id=%s",
                (tenant,),
            ).fetchone()[0]
            db.execute(
                "update governance.usage_policies set query_limit=0 where tenant_id=%s",
                (tenant,),
            )
            try:
                exhausted = client.post(
                    path + "/turn",
                    headers=service,
                    json={**turn, "turn_id": str(uuid4())},
                )
                assert exhausted.status_code == 429
            finally:
                db.execute(
                    "update governance.usage_policies set query_limit=%s where tenant_id=%s",
                    (saved_limit, tenant),
                )
        assert (
            client.delete(path, headers={"test-profile": "personal"}).status_code == 404
        )
        assert (
            client.delete(path, headers={"test-profile": "second"}).status_code == 204
        )
        assert (
            client.post(path + "/turn", headers=service, json=turn).status_code == 410
        )


def test_email_lease_recovery_and_opt_out(workspace_cluster, accounts, monkeypatch):
    monkeypatch.setenv("AXIOS_NOTIFICATION_EMAIL_ENABLED", "1")
    owner, member = actor(accounts, "owner"), actor(accounts, "member")
    notifications.preferences(member, notifications.Preferences(email_enabled=True))
    ticket = issues.open_issue(
        owner, issues.Issue(title="Email fixture", request_key=uuid4())
    )
    issues.update(
        owner,
        ticket["id"],
        issues.Update(expected_revision=0, assignee=accounts["member"][1]),
    )
    notice = next(
        row
        for row in notifications.inbox(member, True, 100)["notifications"]
        if row["subject_id"] == ticket["id"]
    )
    key = notice["id"]
    with psycopg.connect(
        workspace_cluster[0], autocommit=True, row_factory=dict_row
    ) as db:
        db.execute("set role axios_index_worker")
        lost = db.execute("select * from notify.claim_email()").fetchone()
        assert lost["id"] == key
        assert db.execute("select * from notify.claim_email()").fetchone() is None
        db.execute("reset role")
        db.execute(
            "update notify.deliveries set next_at=now()-interval '1 second' where inbox_id=%s",
            (key,),
        )
        db.execute("set role axios_index_worker")
        assert not db.execute(
            "select notify.finish_email(%s,%s,'sent') as accepted", (key, lost["token"])
        ).fetchone()["accepted"]

        def failed(*_):
            raise smtplib.SMTPDataError(451, "Retry fixture")

        assert delivery.run_one(db, failed)
        db.execute("reset role")
        assert db.execute(
            "select state,attempts from notify.deliveries where inbox_id=%s", (key,)
        ).fetchone() == {"state": "queued", "attempts": 2}
        notifications.preferences(
            member, notifications.Preferences(email_enabled=False)
        )
        db.execute(
            "update notify.deliveries set next_at=now() where inbox_id=%s", (key,)
        )
        db.execute("set role axios_index_worker")
        assert delivery.run_one(
            db, lambda *_: pytest.fail("Opted-out recipient reached delivery")
        )
        db.execute("reset role")
        assert (
            db.execute(
                "select state from notify.deliveries where inbox_id=%s", (key,)
            ).fetchone()["state"]
            == "cancelled"
        )
