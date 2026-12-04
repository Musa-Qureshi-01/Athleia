"""Private room credential minting. Public auth is enforced at the gateway."""

from datetime import timedelta
import hmac
import json
import os
from urllib.request import Request, ProxyHandler, build_opener
from uuid import UUID

from starlette.concurrency import run_in_threadpool
from starlette.responses import JSONResponse

from . import config


def mint(values, room, lifetime):
    from livekit import api
    from livekit.protocol.agent_dispatch import RoomAgentDispatch
    from livekit.protocol.room import RoomConfiguration

    room_name = config.ROOM_PREFIX + str(room)
    dispatch = RoomAgentDispatch(agent_name=config.AGENT, metadata=str(room))
    grant = api.VideoGrants(
        room_join=True,
        room=room_name,
        can_publish=True,
        can_subscribe=True,
        can_publish_data=False,
        can_publish_sources=["microphone"],
    )
    token = (
        api.AccessToken(values["LIVEKIT_API_KEY"], values["LIVEKIT_API_SECRET"])
        .with_identity(config.PARTICIPANT)
        .with_ttl(timedelta(seconds=lifetime))
        .with_grants(grant)
        .with_room_config(
            RoomConfiguration(agents=[dispatch], max_participants=2, empty_timeout=20)
        )
        .to_jwt()
    )
    return {"url": values["LIVEKIT_URL"], "token": token}


def worker_ready():
    try:
        opener = build_opener(ProxyHandler({}))
        with opener.open("http://127.0.0.1:8013/", timeout=0.7):
            pass
        with opener.open(Request("http://127.0.0.1:8013/worker"), timeout=0.7) as reply:
            status = json.loads(reply.read(4096))
        return status.get("agent_name") == config.AGENT
    except (OSError, ValueError, AttributeError):
        return False


def allowed(request):
    key = os.getenv("AXIOS_SERVICE_KEY_VOICE", "")
    return len(key) >= 32 and hmac.compare_digest(
        key.encode(), request.headers.get("x-axios-service", "").encode()
    )


async def status(request):
    if not allowed(request):
        return JSONResponse({"detail": "Gateway credential required"}, 403)
    configured = not config.problems(config.load())
    return JSONResponse({"ready": configured and await run_in_threadpool(worker_ready)})


async def token(request):
    if not allowed(request):
        return JSONResponse({"detail": "Gateway credential required"}, 403)
    values = config.load()
    if config.problems(values) or not await run_in_threadpool(worker_ready):
        return JSONResponse({"detail": "Realtime Voice unavailable"}, 503)
    try:
        if int(request.headers.get("content-length", 0)) > 4096:
            raise ValueError()
        body = await request.json()
        room = UUID(body["room"])
        lifetime = int(body["lifetime"])
        if not 30 <= lifetime <= 120:
            raise ValueError()
        return JSONResponse(mint(values, room, lifetime))
    except (ValueError, TypeError, KeyError):
        return JSONResponse({"detail": "Invalid room request"}, 422)
