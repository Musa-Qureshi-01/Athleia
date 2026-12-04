from concurrent.futures import ThreadPoolExecutor
import subprocess
from uuid import uuid4

from fastapi import HTTPException
import psycopg
import pytest

from shared.auth.foundation.store import context, pool, transaction


def profile(users, name):
    with transaction() as db:
        return context(db, users[name][0])


def test_realm_and_tenant_ownership(accounts, cluster):
    org = profile(accounts, "owner")
    personal = profile(accounts, "personal")
    assert org["user_id"] != personal["user_id"] and org["email"] == personal["email"]
    assert (
        org["organization_id"] and personal["account_id"] and personal["role"] is None
    )
    for name, selected in (
        ("owner", personal),
        ("personal", org),
        ("other", org),
        ("second", personal),
    ):
        with pytest.raises(HTTPException) as err, transaction() as db:
            context(db, accounts[name][0], selected["tenant_id"])
        assert err.value.status_code == 403
    with psycopg.connect(cluster[0], autocommit=True) as db:
        with pytest.raises(psycopg.errors.CheckViolation):
            db.execute("insert into tenancy.tenants default values")
        with pytest.raises(psycopg.errors.CheckViolation):
            db.execute(
                "insert into tenancy.tenants(organization_id,account_id) values(%s,%s)",
                (org["organization_id"], personal["account_id"]),
            )
        with pytest.raises(psycopg.errors.ForeignKeyViolation):
            db.execute(
                "insert into organizations.memberships(organization_id,principal_id,role) values(%s,%s,'viewer')",
                (org["organization_id"], personal["user_id"]),
            )
        db.execute(
            "insert into governance.usage_counters values(%s,date_trunc('day',now()),0)",
            (org["tenant_id"],),
        )
        with pytest.raises(psycopg.errors.ForeignKeyViolation) as fk:
            db.execute(
                """insert into governance.usage_events(tenant_id,workspace_id,request_key,operation,fingerprint,window_start)
                       values(%s,%s,%s,'test','fixture',date_trunc('day',now()))""",
                (org["tenant_id"], personal["workspace_id"], uuid4()),
            )
        assert "workspace_id" in fk.value.diag.constraint_name


def test_org_controls(accounts):
    for actor, target, role in (
        ("admin", "owner", "member"),
        ("admin", "member", "admin"),
        ("member", "viewer", "admin"),
        ("owner", "owner", "viewer"),
        ("owner", "other", "viewer"),
    ):
        with pytest.raises(HTTPException) as err, transaction() as db:
            context(db, accounts[actor][0])
            db.execute(
                "select organizations.change_member(%s,%s,false)",
                (accounts[target][1], role),
            )
        assert err.value.status_code == 403
    with pytest.raises(HTTPException) as err, transaction() as db:
        context(db, accounts["viewer"][0])
        db.execute("select organizations.accept_invitation('viewer')")
    assert err.value.status_code == 403
    for active in (False, True):
        with transaction() as db:
            context(db, accounts["owner"][0])
            db.execute(
                "select organizations.change_member(%s,'member',%s)",
                (accounts["member"][1], active),
            )
        if not active:
            with pytest.raises(HTTPException):
                profile(accounts, "member")
    assert "query.run" not in profile(accounts, "viewer")["permissions"]
    with transaction() as db:
        own = context(db, accounts["admin"][0])
        audit = db.execute("select tenant_id from governance.audit_events").fetchall()
        assert audit and {r["tenant_id"] for r in audit} == {own["tenant_id"]}
    with transaction() as db:
        other = context(db, accounts["other"][0])
        audit = db.execute("select tenant_id from governance.audit_events").fetchall()
        assert audit and {r["tenant_id"] for r in audit} == {other["tenant_id"]}


def test_rls_and_pool_cleanup(accounts, cluster):
    personal = profile(accounts, "personal")
    other = profile(accounts, "second")
    with transaction() as db:
        context(db, accounts["personal"][0])
        assert db.execute(
            "select account_id from consumer.account_preferences"
        ).fetchall() == [{"account_id": personal["account_id"]}]
        assert (
            db.execute(
                "update consumer.account_preferences set preferences='{}' where account_id=%s",
                (other["account_id"],),
            ).rowcount
            == 0
        )
        assert db.execute("select * from governance.audit_events").fetchall() == []
        assert (
            db.execute("select id from tenancy.workspaces").fetchone()["id"]
            == personal["workspace_id"]
        )
    with psycopg.connect(cluster[1], autocommit=True) as db:
        with db.transaction():
            db.execute(
                "select set_config('axios.principal',%s,true)",
                (str(personal["user_id"]),),
            )
            db.execute(
                "select set_config('axios.tenant',%s,true)",
                (str(personal["tenant_id"]),),
            )
            assert db.execute("select count(*) from tenancy.workspaces").fetchone() == (
                1,
            )
        assert db.execute("select count(*) from tenancy.workspaces").fetchone() == (0,)
        for statement in (
            "delete from organizations.memberships",
            "insert into tenancy.tenants default values",
            "update organizations.memberships set active=false",
        ):
            with pytest.raises(psycopg.errors.InsufficientPrivilege):
                db.execute(statement)


def test_concurrent_quota_and_restart(accounts, cluster):
    user = accounts["personal"][0]

    def reserve(key):
        try:
            with transaction() as db:
                ctx = context(db, user)
                return db.execute(
                    "select governance.reserve(%s,%s,'search','body') as ok",
                    (ctx["workspace_id"], key),
                ).fetchone()["ok"]
        except HTTPException as exc:
            assert exc.status_code == 429
            return "exhausted"

    k = uuid4()
    with ThreadPoolExecutor(8) as ex:
        assert list(ex.map(reserve, [k] * 8)).count(True) == 1
        outcomes = list(ex.map(reserve, [uuid4() for _ in range(54)]))
    assert outcomes.count(True) == 49 and outcomes.count("exhausted") == 5
    pool().close()
    pool.cache_clear()
    subprocess.run(cluster[2] + ["restart", "-m", "fast"], check=True)
    assert profile(accounts, "personal")["queries_remaining"] == 0
    assert profile(accounts, "second")["queries_remaining"] == 50
    assert reserve(k) is False
