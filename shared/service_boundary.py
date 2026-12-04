"""Only the gateway can dispatch application requests to private upstreams."""
import hmac
import os

from starlette.datastructures import Headers
from starlette.responses import JSONResponse


def development_docs():
    return (
        os.getenv("ENVIRONMENT", "").lower() == "development"
        and os.getenv("AXIOS_DEV_DOCS") == "1"
    )


def service_key(name):
    return os.getenv("AXIOS_SERVICE_KEY_" + name.upper(), "")


def matches(expected, actual):
    return len(expected) >= 32 and hmac.compare_digest(
        expected.encode(), actual.encode()
    )


class ServiceBoundary:
    def __init__(self, app, service):
        self.app = app
        self.service = service

    async def __call__(self, scope, receive, send):
        if scope["type"] == "lifespan":
            return await self.app(scope, receive, send)
        if scope["type"] == "websocket":
            await send({"type": "websocket.close", "code": 1008})
            return
        path = scope["path"]
        if (
            path
            in {
                "/health",
                "/api/v1/health",
                "/api/v1/assistant/health",
                "/__gateway/health",
            }
            and scope["method"] == "GET"
        ):
            return await JSONResponse({"status": "healthy"})(scope, receive, send)
        if path.endswith(("/docs", "/redoc", "/openapi.json", "/docs/oauth2-redirect")):
            if development_docs():
                return await self.app(scope, receive, send)
            return await JSONResponse({"detail": "Unavailable"}, status_code=404)(
                scope, receive, send
            )
        if not matches(
            service_key(self.service), Headers(scope=scope).get("x-axios-service", "")
        ):
            return await JSONResponse(
                {"detail": "Gateway credential required"}, status_code=403
            )(scope, receive, send)
        return await self.app(scope, receive, send)
