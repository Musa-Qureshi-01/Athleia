from contextlib import contextmanager

from fastapi import HTTPException
from shared.auth.foundation.store import scoped, transaction
from .retrieval import retrieve


@contextmanager
def unit(request):
    with transaction(request.state.audit_id) as db:
        ctx = scoped(db, request)
        path = request.url.path
        application = (
            "assistant"
            if "/assistant/" in path or "/voice/" in path
            else "search" if "/retrieve/" in path or "/reason/" in path else "documents"
        )
        if (
            application == "search" or path.endswith(("/assistant/chat","/voice/answer"))
        ) and "query.run" not in ctx["permissions"]:
            raise HTTPException(403, "Query access denied")
        if application not in ctx["applications"]:
            raise HTTPException(403, "Application access denied")
        db.execute(
            "select set_config('axios.workspace',%s,true)", (str(ctx["workspace_id"]),)
        )
        yield db, ctx


def one(row):
    if row is None:
        raise HTTPException(404, "Resource unavailable")
    return row


def locator(db, version):
    return one(
        db.execute(
            "select * from knowledge.versions where id=%s", (version,)
        ).fetchone()
    )


def search(db, query, mode, limit):
    return retrieve(db, query, mode, limit)["results"]


DOCS = """select d.id,d.title as name,d.creator,d.visibility,d.collection_id,d.active_version,d.created_at as "uploadedAt",
 coalesce(v.bytes,0) as size,coalesce(v.media_type,'text/plain') as category,
 coalesce(v.state,'uploading') as state,v.id as latest_version
 from knowledge.documents d left join lateral
 (select id,bytes,media_type,state from knowledge.versions where (tenant_id,workspace_id,document_id)=(d.tenant_id,d.workspace_id,d.id) order by ordinal desc limit 1) v on true"""


def list_docs(db, collection=None, before=None, limit=100):
    return db.execute(
        DOCS
        + """ where d.tenant_id=tenancy.selected() and d.workspace_id=knowledge.space() and (%s::uuid is null or d.collection_id=%s) and (%s::uuid is null or d.id<%s)
     order by d.id desc limit %s""",
        (collection, collection, before, before, limit),
    ).fetchall()
