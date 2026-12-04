"""Enterprise Integration Service. Owns connector OAuth, credentials, and sync."""

from datetime import datetime, timedelta, timezone
from hashlib import sha256
from secrets import token_urlsafe
from threading import BoundedSemaphore
from typing import Literal
from uuid import UUID, uuid4, uuid5

from fastapi import APIRouter, HTTPException, Request
from pydantic import Field

from shared.auth.foundation.store import transaction
from shared.knowledge import objects
from shared.knowledge.repository import locator
from . import providers
from .boundary import Payload, record, require, scope, sha

router = APIRouter(prefix="/api/v1/integrations")
SYNC_SLOTS = BoundedSemaphore(3)
Provider = Literal["github", "google-drive"]


class Connect(Payload):
    provider: Provider
    target: str = Field(min_length=1, max_length=400)


class Callback(Payload):
    state: str = Field(pattern=r"^[A-Za-z0-9_-]{32,120}$")
    code: str = Field(min_length=1, max_length=4096)


@router.get("/connections")
def connections(request: Request):
    with transaction(request.state.audit_id) as db:
        ctx = scope(db, request)
        sources = db.execute(
            """select s.id,s.connector,s.external_id,s.state,
            s.checkpoint,s.last_success,c.expires_at,c.last_verified
            from knowledge.sources s left join integrations.credentials c on c.source_id=s.id
            where s.connector in ('github','google-drive') order by s.created_at desc limit 40"""
        ).fetchall()
        now = datetime.now(timezone.utc)
        for row in sources:
            if row["state"] == "ready" and (
                not row["last_verified"]
                or row["last_verified"] <= now - timedelta(minutes=15)
                or not row["expires_at"]
                or row["expires_at"] <= now
            ):
                row["state"] = "verification_required"
        return {
            "sources": sources,
            "providers": [
                {"id": name, "configured": providers.configured(name)}
                for name in providers.PROVIDERS
            ],
            "can_manage": "organization.manage" in ctx["permissions"],
        }


@router.post("/oauth/start")
def oauth_start(request: Request, body: Connect):
    target = providers.validate_target(body.provider, body.target)
    nonce, verifier, flow = token_urlsafe(32), token_urlsafe(48), uuid4()
    link = providers.authorization_url(body.provider, nonce, verifier)
    secret = providers.seal(verifier, flow)
    with transaction(request.state.audit_id) as db:
        ctx = scope(db, request, manage=True)
        db.execute(
            "delete from integrations.oauth_flows where consumed or expires_at<=now()"
        )
        db.execute(
            """insert into integrations.oauth_flows(id,tenant_id,workspace_id,owner_id,provider,target,session_id,nonce_digest,secret)
            values(%s,%s,%s,%s,%s,%s,%s,%s,%s)""",
            (
                flow,
                ctx["tenant_id"],
                ctx["workspace_id"],
                ctx["user_id"],
                body.provider,
                target,
                request.state.session.sid,
                sha(nonce),
                secret,
            ),
        )
    return {"authorization_url": link}


@router.post("/oauth/finish")
def oauth_finish(request: Request, body: Callback):
    with transaction(request.state.audit_id) as db:
        scope(db, request, manage=True)
        flow = require(
            db.execute(
                """update integrations.oauth_flows set consumed=true
            where nonce_digest=%s and expires_at>now() and not consumed and session_id=%s
            returning id,provider,target,secret""",
                (sha(body.state), request.state.session.sid),
            ).fetchone()
        )
    try:
        creds, expires = providers.token(
            flow["provider"],
            grant_type="authorization_code",
            code=body.code,
            code_verifier=providers.unseal(flow["secret"], flow["id"]),
        )
    except providers.UpstreamError:
        raise HTTPException(
            422, "Provider authorization failed. Start a new connection."
        ) from None
    with transaction(request.state.audit_id) as db:
        ctx = scope(db, request, manage=True)
        key = (ctx["tenant_id"], ctx["workspace_id"], flow["provider"], flow["target"])
        db.execute(
            """insert into knowledge.sources(tenant_id,workspace_id,connector,external_id,owner_id)
            values(%s,%s,%s,%s,%s) on conflict(tenant_id,workspace_id,connector,external_id) do nothing""",
            (*key, ctx["user_id"]),
        )
        source = require(
            db.execute(
                """select id from knowledge.sources where
            (tenant_id,workspace_id,connector,external_id)=(%s,%s,%s,%s) for update""",
                key,
            ).fetchone()
        )["id"]
        db.execute(
            """insert into integrations.credentials(source_id,tenant_id,workspace_id,owner_id,ciphertext,expires_at)
            values(%s,%s,%s,%s,%s,%s) on conflict(source_id) do update
            set ciphertext=excluded.ciphertext,expires_at=excluded.expires_at,last_verified=null""",
            (
                source,
                ctx["tenant_id"],
                ctx["workspace_id"],
                ctx["user_id"],
                providers.seal(creds, source),
                expires,
            ),
        )
        db.execute(
            "update knowledge.sources set state='ready',updated_at=now() where id=%s",
            (source,),
        )
        record(db, "connector.authorized", source)
    return {"source_id": source, "state": "verification_required"}


def sync_source(db, ctx, source_id):
    if (
        not {"organization.manage", "documents.upload"}.issubset(ctx["permissions"])
        or "documents" not in ctx["applications"]
    ):
        raise HTTPException(
            403, "Connector sync requires organization and document permissions"
        )
    if not SYNC_SLOTS.acquire(blocking=False):
        raise HTTPException(
            429, "Connector sync capacity reached", headers={"Retry-After": "5"}
        )
    try:
        return sync_locked_source(db, ctx, source_id)
    finally:
        SYNC_SLOTS.release()


def sync_locked_source(db, ctx, source_id):
    source = require(
        db.execute(
            """select s.*, c.ciphertext, c.expires_at from knowledge.sources s
        join integrations.credentials c on c.source_id=s.id where s.id=%s for update of s,c""",
            (source_id,),
        ).fetchone()
    )
    provider = source["connector"]
    if provider not in providers.PROVIDERS:
        raise HTTPException(422, "Unsupported source")
    credential = providers.unseal(source["ciphertext"], source_id)

    def refresh():
        refreshed, expires = providers.token(
            provider,
            grant_type="refresh_token",
            refresh_token=credential["refresh_token"],
        )
        db.execute(
            "update integrations.credentials set ciphertext=%s,expires_at=%s where source_id=%s",
            (providers.seal(refreshed, source_id), expires, source_id),
        )
        return refreshed

    try:
        renewed = source["expires_at"] <= datetime.now(timezone.utc) + timedelta(
            seconds=30
        )
        if renewed:
            credential = refresh()
        try:
            version, filename, content = providers.source_file(
                provider,
                source["external_id"],
                credential["access_token"],
                source["checkpoint"],
            )
        except providers.UpstreamError as exc:
            if exc.code != 401 or renewed:
                raise
            credential = refresh()
            version, filename, content = providers.source_file(
                provider,
                source["external_id"],
                credential["access_token"],
                source["checkpoint"],
            )
    except providers.UpstreamError as exc:
        state = "disconnected" if exc.code in (400, 401, 403, 404) else "failed"
        db.execute(
            "update knowledge.sources set state=%s,updated_at=now() where id=%s",
            (state, source_id),
        )
        db.execute(
            "update integrations.credentials set last_verified=null where source_id=%s",
            (source_id,),
        )
        record(db, "connector.sync." + state, source_id)
        return {"state": state}
    db.execute(
        "update integrations.credentials set last_verified=now() where source_id=%s",
        (source_id,),
    )
    db.execute(
        "update knowledge.sources set state='ready',checkpoint=%s,last_success=now(),updated_at=now() where id=%s",
        (version, source_id),
    )
    if content is None:
        record(db, "connector.sync.unchanged", source_id)
        return {"state": "unchanged"}
    mapped = db.execute(
        "select document_id from knowledge.external_resources where source_id=%s and external_key=%s",
        (source_id, source["external_id"]),
    ).fetchone()
    backend, bucket = objects.storage_config()
    version_id = db.execute(
        "select knowledge.begin_upload(%s,%s,null,%s,'private',%s,%s,%s,%s,%s) as id",
        (
            uuid5(source_id, version),
            mapped["document_id"] if mapped else None,
            filename,
            filename,
            len(content),
            sha256(content).hexdigest(),
            backend,
            bucket,
        ),
    ).fetchone()["id"]
    row = locator(db, version_id)
    objects.validate_bytes(content, row)
    if row["state"] == "uploading":
        objects.write(row, content)
        db.execute("select knowledge.complete_upload(%s)", (version_id,))
    db.execute(
        """insert into knowledge.external_resources(tenant_id,workspace_id,source_id,external_key,document_id,revision)
        values(%s,%s,%s,%s,%s,%s) on conflict(source_id,external_key) do update set revision=excluded.revision""",
        (
            ctx["tenant_id"],
            ctx["workspace_id"],
            source_id,
            source["external_id"],
            row["document_id"],
            version,
        ),
    )
    record(db, "connector.sync.ingestion_queued", source_id)
    return {
        "state": "queued",
        "document_id": row["document_id"],
        "version_id": version_id,
    }


@router.post("/connections/{source_id}/sync")
def synchronize(request: Request, source_id: UUID):
    with transaction(request.state.audit_id) as db:
        ctx = scope(db, request, manage=True)
        return sync_source(db, ctx, source_id)


@router.delete("/connections/{source_id}")
def disconnect(request: Request, source_id: UUID):
    with transaction(request.state.audit_id) as db:
        scope(db, request, manage=True)
        source = require(
            db.execute(
                "update knowledge.sources set state='disconnected',updated_at=now() where id=%s returning id,connector",
                (source_id,),
            ).fetchone()
        )
        credential = db.execute(
            "delete from integrations.credentials where source_id=%s returning ciphertext",
            (source_id,),
        ).fetchone()
        record(db, "connector.disconnected", source["id"])
    revoked = False
    if credential and source["connector"] in providers.PROVIDERS:
        try:
            providers.revoke(
                source["connector"],
                providers.unseal(credential["ciphertext"], source_id),
            )
        except (providers.UpstreamError, HTTPException):
            pass
        else:
            revoked = True
    return {"state": "disconnected", "provider_revoked": revoked}
