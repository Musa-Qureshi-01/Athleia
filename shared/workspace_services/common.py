from fastapi import HTTPException

from shared.auth.foundation.store import scoped


def scope(db, request):
    context = scoped(db, request)
    db.execute(
        "select set_config('axios.workspace',%s,true)", (str(context["workspace_id"]),)
    )
    db.execute("set local statement_timeout='5s'")
    db.execute("set local lock_timeout='2s'")
    return context


def audit(db, operation, target):
    db.execute("select governance.record(%s,%s)", (operation, str(target)))


def require(row):
    if row is None:
        raise HTTPException(404, "Resource unavailable in this workspace")
    return row
