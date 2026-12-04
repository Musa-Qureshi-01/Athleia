"""Real PostgreSQL policy, persistence and recovery checks on disposable databases."""

from pathlib import Path
from uuid import uuid4

import psycopg
import pytest
from fastapi import HTTPException
from shared.auth.foundation.store import context, transaction

ROOT = Path(__file__).resolve().parents[2]


def scope(db, users, user):
    ctx = context(db, users[user][0])
    db.execute(
        "select set_config('axios.workspace',%s,true)", (str(ctx["workspace_id"]),)
    )
    return ctx


def test_private_resources(knowledge_db, accounts):
    with transaction() as db:
        scope(db, accounts, "owner")
        vid = db.execute(
            "select knowledge.begin_upload(%s,null,null,'Classification','private','a.txt',4,%s,'local','fixture') as v",
            (uuid4(), "a" * 64),
        ).fetchone()["v"]
        doc = db.execute(
            "select document_id from knowledge.versions where id=%s", (vid,)
        ).fetchone()["document_id"]
    for name in ("admin", "other", "personal", "second"):
        with transaction() as db:
            scope(db, accounts, name)
            assert not db.execute(
                "select id from knowledge.documents where id=%s", (doc,)
            ).fetchone()
        with pytest.raises(HTTPException) as err, transaction() as db:
            scope(db, accounts, name)
            db.execute("select knowledge.change_document(%s,'bad',null,null)", (doc,))
        assert err.value.status_code == 403
    with transaction() as db:
        scope(db, accounts, "owner")
        db.execute(
            "select knowledge.share_resource(%s,null,%s,null,true)",
            (doc, accounts["member"][1]),
        )
    with transaction() as db:
        scope(db, accounts, "member")
        assert db.execute(
            "select id from knowledge.documents where id=%s", (doc,)
        ).fetchone()
    with transaction() as db:
        scope(db, accounts, "owner")
        db.execute(
            "select knowledge.share_resource(%s,null,%s,null,false)",
            (doc, accounts["member"][1]),
        )
    with transaction() as db:
        scope(db, accounts, "member")
        assert not db.execute(
            "select id from knowledge.documents where id=%s", (doc,)
        ).fetchone()
