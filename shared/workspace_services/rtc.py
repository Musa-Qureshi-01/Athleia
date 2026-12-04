"""Short-lived server-only delegation from a LiveKit room to Axios authorization."""

from dataclasses import asdict
from hashlib import sha256
import json
from types import SimpleNamespace
from uuid import UUID, uuid4
import time

from fastapi import APIRouter, HTTPException, Request, Response
import httpx
from pydantic import BaseModel, ConfigDict
from redis.exceptions import RedisError

from shared.auth.foundation import limits
from shared.auth.foundation.provider import Session
from shared.auth.foundation.store import transaction
from shared.service_boundary import matches, service_key

from . import voice
from .common import scope

router = APIRouter(prefix="/api/v1/voice")
TTL = 900


class RoomRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    session_id: UUID | None = None


class AgentTurn(voice.SpokenQuestion):
    turn_id: UUID


def cache(action, room, *args, **kwargs):
    try:
        return getattr(limits.backend(), action)(
            f"axios:voice:rtc:{room}", *args, **kwargs
        )
    except RedisError:
        raise HTTPException(503, "Voice session store unavailable") from None


def local_voice(path, *, payload=None):
    key = service_key("voice")
    if len(key) < 32:
        raise HTTPException(503, "Realtime voice service unavailable")
    try:
        with httpx.Client(timeout=2, trust_env=False, follow_redirects=False) as client:
            result = client.request(
                "POST" if payload else "GET",
                voice.VOICE_HOST + path,
                json=payload,
                headers={"x-axios-service": key},
            )
            result.raise_for_status()
            return result.json()
    except (httpx.HTTPError, ValueError):
        raise HTTPException(503, "Realtime voice service unavailable") from None


@router.get("/rtc/status")
def ready():
    try:
        return {"available": local_voice("/rtc/status").get("ready") is True}
    except HTTPException:
        return {"available": False}


@router.post("/rtc")
def open_room(request: Request, body: RoomRequest):
    session = request.state.session
    lifetime = min(TTL, session.expires - int(time.time()))
    if lifetime < 30:
        raise HTTPException(401, "Sign in again before starting a voice conversation")
    if body.session_id:
        voice.conversation(request, body.session_id)
    with transaction(request.state.audit_id) as db:
        ctx = scope(db, request)
    room = uuid4()
    token = local_voice(
        "/rtc/token", payload={"room": str(room), "lifetime": min(120, lifetime)}
    )
    binding = {
        "session": asdict(session),
        "principal": str(ctx["user_id"]),
        "workspace": str(ctx["workspace_id"]),
        "selection": request.headers.get("x-workspace-selection"),
        "saved": str(body.session_id) if body.session_id else None,
    }
    cache("set", room, json.dumps(binding), ex=lifetime)
    return {**token, "room_id": room, "session_seconds": lifetime}


@router.delete("/rtc/{room}", status_code=204)
def close_room(request: Request, room: UUID):
    stored = cache("get", room)
    if stored:
        binding = json.loads(stored)
        with transaction(request.state.audit_id) as db:
            ctx = scope(db, request)
        if binding["principal"] != str(ctx["user_id"]) or binding["workspace"] != str(
            ctx["workspace_id"]
        ):
            raise HTTPException(404, "Voice room unavailable")
        cache("delete", room)
    return Response(status_code=204)


@router.post("/rtc/{room}/turn", include_in_schema=False)
def agent_turn(room: UUID, body: AgentTurn, request: Request):
    from app.policy.authority import POLICIES, authorize

    if not matches(service_key("voice"), request.headers.get("x-axios-service", "")):
        raise HTTPException(403, "Voice service credential required")
    stored = cache("get", room)
    if not stored:
        raise HTTPException(410, "Voice conversation ended")
    binding = json.loads(stored)
    session = Session(**binding["session"])
    if session.expires <= time.time():
        raise HTTPException(401, "Voice sign-in expired")
    path = "/api/v1/voice/answer"
    headers = {
        "x-axios-workspace": binding["workspace"],
        "idempotency-key": str(body.turn_id),
    }
    if binding["selection"]:
        headers["x-workspace-selection"] = binding["selection"]
    delegated = SimpleNamespace(
        state=SimpleNamespace(audit_id=request.state.audit_id, session=session),
        headers=headers,
        url=SimpleNamespace(path=path),
        method="POST",
    )
    turn = voice.SpokenQuestion(
        message=body.message,
        previous_question=body.previous_question,
        session_id=binding["saved"],
    )
    authorize(
        delegated,
        POLICIES["POST", path],
        sha256(turn.model_dump_json().encode()).hexdigest(),
    )
    if str(delegated.state.principal) != binding["principal"]:
        raise HTTPException(403, "Voice identity has changed")
    return voice.answer(delegated, turn)
