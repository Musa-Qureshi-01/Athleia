"""Apply the admission limit to streamed bodies as well as Content-Length."""

import asyncio
import os
from fastapi import HTTPException
from starlette.datastructures import Headers
from starlette.responses import JSONResponse

from app.policy.authority import body_limit, classify


class BodyLimit:
    def __init__(self, app):
        self.app = app
        self.upload_slots = asyncio.Semaphore(max(1, min(16, int(os.getenv("AXIOS_UPLOAD_CONCURRENCY", "4")))))

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        policy = classify(scope["method"], scope["path"])
        if not policy:
            return await self.app(scope, receive, send)
        limit = body_limit(policy)
        lengths = Headers(scope=scope).getlist("content-length")
        if lengths and (len(lengths) != 1 or not lengths[0].isascii()
                        or not lengths[0].isdecimal() or len(lengths[0]) > 10
                        or int(lengths[0]) > limit):
            return await JSONResponse({"detail": "Request exceeds size limit"}, 413)(scope, receive, send)
        size = 0

        async def bounded_receive():
            nonlocal size
            message = await receive()
            if message["type"] == "http.request":
                size += len(message.get("body", b""))
                if size > limit:
                    raise HTTPException(413, "Request exceeds size limit")
            return message

        if policy.category != "ingestion":
            return await self.app(scope, bounded_receive, send)
        if self.upload_slots.locked():
            return await JSONResponse(
                {"detail": "Upload capacity reached"}, 429, headers={"Retry-After": "5"},
            )(scope, receive, send)
        async with self.upload_slots:
            await self.app(scope, bounded_receive, send)
