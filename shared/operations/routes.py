"""Organization-only Task 09 APIs backed by the authoritative operations schemas."""

from datetime import datetime, timedelta, timezone
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, HTTPException, Request
from psycopg import sql
from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, StringConstraints

from shared.auth.foundation.store import scoped, transaction
from .analysis import MAX_BASELINE, MIN_BASELINE, MODEL_VERSION, assess, trend

router = APIRouter(prefix="/api/v1")
Short = Annotated[str, StringConstraints(min_length=1, max_length=100)]
Origin = Literal["simulated", "historical", "live"]


class Payload(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class Channel(Payload):
    asset_id: UUID
    sensor_key: Short
    unit: Annotated[str, StringConstraints(min_length=1, max_length=32)]


class Observation(Payload):
    source_event_key: Annotated[str, StringConstraints(min_length=1, max_length=120)]
    origin: Origin
    observed_at: AwareDatetime
    value: Annotated[float, Field(allow_inf_nan=False, ge=-1e15, le=1e15)]


class Observations(Payload):
    events: list[Observation] = Field(min_length=1, max_length=100)


class Event(Payload):
    request_id: UUID
    occurred_at: AwareDatetime
    kind: Literal["inspection", "maintenance", "failure"]
    note: str = Field(min_length=1, max_length=2400)
    chunk_id: UUID | None = None


class Analyze(Payload):
    request_id: UUID
    channel_id: UUID
    origin: Origin


class Requirement(Payload):
    requirement_key: Short
    revision: str = Field(min_length=1, max_length=60)
    title: str = Field(min_length=1, max_length=160)
    checklist: str = Field(min_length=1, max_length=4000)
    kind: Literal["regulatory", "policy", "procedure", "control"]
    source_reference: str = Field(min_length=1, max_length=300)


class Assessment(Payload):
    request_id: UUID
    requirement_id: UUID
    asset_id: UUID | None = None
    chunk_id: UUID | None = None
    risk: Literal["unclassified", "low", "medium", "high"] = "unclassified"


class Review(Payload):
    expected_revision: int = Field(ge=0)
    outcome: Literal["accepted", "rejected", "remediation_required", "remediated"]
    note: str = Field(min_length=1, max_length=2000)


def scope(db, request):
    db.execute("set local statement_timeout='5s'")
    db.execute("set local lock_timeout='2s'")
    ctx = scoped(db, request)
    db.execute(
        "select set_config('axios.workspace',%s,true)", (str(ctx["workspace_id"]),)
    )
    return {"tenant_id": ctx["tenant_id"], "workspace_id": ctx["workspace_id"]}


def audit(db, operation, id):
    db.execute("select governance.record(%s,%s)", (operation, str(id)))


def require_row(db, query, args):
    row = db.execute(query, args).fetchone()
    if row is None:
        raise HTTPException(404, "Record unavailable in this workspace")
    return row


def record(db, relation, values, key, operation):
    # Relation, column, and conflict identifiers are declared by the routes.
    table = sql.Identifier(*relation.split("."))
    columns = sql.SQL(", ").join(map(sql.Identifier, values))
    targets = sql.SQL(", ").join(map(sql.Identifier, key))
    placeholders = sql.SQL(", ").join([sql.Placeholder()] * len(values))
    row = db.execute(
        sql.SQL(
            "insert into {} ({}) values ({}) on conflict ({}) do nothing returning *"
        ).format(table, columns, placeholders, targets),
        tuple(values.values()),
    ).fetchone()
    if row:
        audit(db, operation, row["id"])
        return row
    predicates = sql.SQL(" and ").join(
        sql.SQL("{} = %s").format(sql.Identifier(field)) for field in key
    )
    row = db.execute(
        sql.SQL("select * from {} where {}").format(table, predicates),
        tuple(values[field] for field in key),
    ).fetchone()
    if not row or any(row[k] != value for k, value in values.items()):
        raise HTTPException(409, "Request key was already used with different data")
    return row


@router.get("/maintenance/assets")
def assets(request: Request):
    with transaction(request.state.audit_id) as db:
        scope(db, request)
        return db.execute(
            "select id,site_key,asset_key,created_at from assets.registry order by site_key,asset_key limit 200"
        ).fetchall()


@router.get("/maintenance/assets/{asset}")
def asset_profile(request: Request, asset: UUID):
    with transaction(request.state.audit_id) as db:
        scope(db, request)
        profile = require_row(
            db,
            "select id,site_key,asset_key from assets.registry where id=%s",
            (asset,),
        )
        sources = db.execute(
            """select distinct p.document_id,p.version_id,p.id as chunk_id,p.page,p.section as section_path,p.document_name
               from assets.mentions m join knowledge.entities e on e.id=m.entity_id
               join knowledge.live_passages p on p.id=e.evidence where m.asset_id=%s
               order by p.document_name,p.page,p.id limit 40""",
            (asset,),
        ).fetchall()
        timeline = db.execute(
            "select id,occurred_at,kind,note,chunk_id from maintenance.events where asset_id=%s order by occurred_at desc,id limit 100",
            (asset,),
        ).fetchall()
        return {**profile, "sources": sources, "timeline": timeline}


@router.post("/maintenance/assets/{asset}/events")
def add_event(request: Request, asset: UUID, body: Event):
    with transaction(request.state.audit_id) as db:
        values = scope(db, request) | {"asset_id": asset} | body.model_dump()
        return record(
            db,
            "maintenance.events",
            values,
            ("tenant_id", "workspace_id", "request_id"),
            "maintenance.event.recorded",
        )


@router.get("/telemetry/channels")
def channels(request: Request, asset: UUID | None = None):
    with transaction(request.state.audit_id) as db:
        scope(db, request)
        if asset is not None:
            return db.execute(
                "select * from telemetry.channels where asset_id=%s order by sensor_key limit 100",
                (asset,),
            ).fetchall()
        return db.execute(
            "select * from telemetry.channels order by asset_id,sensor_key limit 200"
        ).fetchall()


@router.post("/telemetry/channels")
def add_channel(request: Request, body: Channel):
    with transaction(request.state.audit_id) as db:
        return record(
            db,
            "telemetry.channels",
            scope(db, request) | body.model_dump(),
            ("asset_id", "sensor_key"),
            "telemetry.channel.created",
        )


def series(db, channel, origin, limit):
    return db.execute(
        """select id, observed_at, value, origin, source_event_key from telemetry.observations
           where channel_id=%s and origin=%s order by observed_at desc,id desc limit %s""",
        (channel, origin, limit),
    ).fetchall()[::-1]


@router.get("/telemetry/channels/{channel}/observations")
def observations(request: Request, channel: UUID, origin: Origin = "live"):
    with transaction(request.state.audit_id) as db:
        scope(db, request)
        require_row(db, "select id from telemetry.channels where id=%s", (channel,))
        return series(db, channel, origin, MAX_BASELINE + 1)


@router.post("/telemetry/channels/{channel}/observations")
def add_observations(request: Request, channel: UUID, body: Observations):
    latest = datetime.now(timezone.utc) + timedelta(minutes=5)
    with transaction(request.state.audit_id) as db:
        base = scope(db, request) | {"channel_id": channel}
        require_row(db, "select id from telemetry.channels where id=%s", (channel,))
        ids = []
        for event in body.events:
            if event.observed_at > latest:
                raise HTTPException(422, "Observation is too far in the future")
            row = record(
                db,
                "telemetry.observations",
                base | event.model_dump(),
                ("channel_id", "source_event_key"),
                "telemetry.observation.recorded",
            )
            ids.append(row["id"])
        return {"observation_ids": ids}


@router.get("/maintenance/assessments")
def maintenance_assessments(request: Request, channel: UUID):
    with transaction(request.state.audit_id) as db:
        scope(db, request)
        return db.execute(
            "select * from maintenance.assessments where channel_id=%s order by created_at desc,id limit 40",
            (channel,),
        ).fetchall()


@router.post("/maintenance/assessments")
def analyze(request: Request, body: Analyze):
    with transaction(request.state.audit_id) as db:
        base = scope(db, request)
        # Serialize same-key assessments so a retry cannot recompute a different window.
        lock_key = f"maintenance:{base['workspace_id']}:{body.request_id}"
        db.execute("select pg_advisory_xact_lock(hashtextextended(%s,0))", (lock_key,))
        existing = db.execute(
            "select * from maintenance.assessments where request_id=%s",
            (body.request_id,),
        ).fetchone()
        if existing:
            if (
                existing["origin"] != body.origin
                or existing["channel_id"] != body.channel_id
            ):
                raise HTTPException(
                    409, "Request key was already used with different data"
                )
            return existing
        require_row(
            db, "select id from telemetry.channels where id=%s", (body.channel_id,)
        )
        rows = series(db, body.channel_id, body.origin, MAX_BASELINE + 1)
        if len(rows) <= MIN_BASELINE:
            raise HTTPException(
                422,
                f"At least {MIN_BASELINE + 1} observations of this origin are required",
            )
        measurements = [row["value"] for row in rows]
        first = rows[0]["observed_at"]
        hours = [(row["observed_at"] - first).total_seconds() / 3600 for row in rows]
        result = assess(measurements)
        values = (
            base
            | body.model_dump()
            | result
            | {
                "model_version": MODEL_VERSION,
                "first_observation": rows[0]["id"],
                "last_observation": rows[-1]["id"],
                "sample_count": len(rows),
                "observation_ids": [row["id"] for row in rows],
                "trend_per_hour": trend(hours, measurements),
            }
        )
        return record(
            db,
            "maintenance.assessments",
            values,
            ("tenant_id", "workspace_id", "request_id"),
            "maintenance.health.assessed",
        )


@router.get("/compliance/requirements")
def requirements(request: Request):
    with transaction(request.state.audit_id) as db:
        scope(db, request)
        return db.execute(
            "select * from compliance.requirement_versions order by requirement_key,created_at desc,id limit 200"
        ).fetchall()


@router.post("/compliance/requirements")
def add_requirement(request: Request, body: Requirement):
    with transaction(request.state.audit_id) as db:
        return record(
            db,
            "compliance.requirement_versions",
            scope(db, request) | body.model_dump(),
            ("tenant_id", "workspace_id", "requirement_key", "revision"),
            "compliance.requirement.published",
        )


@router.get("/compliance/assessments")
def compliance_assessments(request: Request):
    with transaction(request.state.audit_id) as db:
        scope(db, request)
        return db.execute(
            """select a.*, r.revision as review_revision, r.outcome, r.note as review_note,
               p.document_name,p.document_id,p.version_id,p.page,p.section as section_path
               from compliance.assessments a left join lateral (
               select revision,outcome,note from compliance.reviews where assessment_id=a.id
               order by revision desc limit 1) r on true
               left join knowledge.live_passages p on p.id=a.chunk_id
               order by a.created_at desc,a.id limit 100"""
        ).fetchall()


@router.post("/compliance/assessments")
def add_assessment(request: Request, body: Assessment):
    with transaction(request.state.audit_id) as db:
        return record(
            db,
            "compliance.assessments",
            scope(db, request)
            | body.model_dump()
            | {"gap": "evidence_submitted" if body.chunk_id else "evidence_missing"},
            ("tenant_id", "workspace_id", "request_id"),
            "compliance.assessment.opened",
        )


@router.get("/compliance/assessments/{assessment}/report")
def assessment_report(request: Request, assessment: UUID):
    with transaction(request.state.audit_id) as db:
        scope(db, request)
        row = require_row(
            db,
            """select a.id,a.gap,a.risk,a.created_at,a.asset_id,
            r.requirement_key,r.revision,r.title,r.checklist,r.source_reference,
            p.id as chunk_id,p.document_id,p.document_name,p.version_id,p.page,p.section,
            p.start_offset,left(p.content,1000) as source_excerpt
            from compliance.assessments a join compliance.requirement_versions r on r.id=a.requirement_id
            left join knowledge.live_passages p on a.chunk_id=p.id where a.id=%s""",
            (assessment,),
        )
        decisions = db.execute(
            "select revision,outcome,note,created_at from compliance.reviews where assessment_id=%s order by revision desc limit 100",
            (assessment,),
        ).fetchall()
        return {
            "purpose": "Advisory assessment for human review",
            "assessment": row,
            "review_history": decisions,
        }


@router.post("/compliance/assessments/{assessment}/reviews")
def review(request: Request, assessment: UUID, body: Review):
    with transaction(request.state.audit_id) as db:
        base = scope(db, request)
        lock_key = f"compliance:{base['workspace_id']}:{assessment}"
        db.execute("select pg_advisory_xact_lock(hashtextextended(%s,0))", (lock_key,))
        current = require_row(
            db, "select gap from compliance.assessments where id=%s", (assessment,)
        )
        last = db.execute(
            "select * from compliance.reviews where assessment_id=%s order by revision desc limit 1",
            (assessment,),
        ).fetchone()
        revision = last["revision"] if last else 0
        if revision != body.expected_revision:
            raise HTTPException(409, "Assessment changed. Refresh before reviewing.")
        if body.outcome == "accepted" and current["gap"] == "evidence_missing":
            raise HTTPException(422, "Acceptance requires source evidence")
        if body.outcome == "remediated" and (
            not last or last["outcome"] != "remediation_required"
        ):
            raise HTTPException(409, "Remediation must be requested before completion")
        return record(
            db,
            "compliance.reviews",
            base
            | {
                "assessment_id": assessment,
                "revision": revision + 1,
                "outcome": body.outcome,
                "note": body.note,
            },
            ("assessment_id", "revision"),
            "compliance.assessment.reviewed",
        )
