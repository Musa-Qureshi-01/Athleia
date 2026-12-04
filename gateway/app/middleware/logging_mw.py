"""
Structured Request/Response Logging Middleware.

Logs every request and response with a consistent set of fields.
The entry and exit log lines are correlated by request_id so they
can be joined in any log aggregation system.

Fields emitted on entry:
  method, path, client_ip, request_id, correlation_id

Fields emitted on exit:
  method, path, status_code, duration_ms, request_id

Errors (5xx from upstream or gateway internal) are logged at ERROR level.
"""

from __future__ import annotations

import time

from starlette.middleware.base import BaseHTTPMiddleware, RequestResponseEndpoint
from starlette.requests import Request
from starlette.responses import Response

from app.core.logging import get_logger
from app.metrics import prometheus
from app.policy.authority import classify
from shared.telemetry import span

logger = get_logger(__name__)


class LoggingMiddleware(BaseHTTPMiddleware):
    """
    Emits structured log lines at request entry and response exit.

    Runs after RequestIDMiddleware so request_id and correlation_id
    are already bound to the structlog context.
    """

    async def dispatch(
        self, request: Request, call_next: RequestResponseEndpoint
    ) -> Response:
        request_id = getattr(request.state, "request_id", "-")
        path = request.url.path
        policy = classify(request.method, path)
        operation = policy.application or policy.service or policy.category if policy else "other"
        start = time.perf_counter()
        status = 500
        with span(f"gateway.{operation}", request.headers) as trace:
            try:
                response = await call_next(request)
                status = response.status_code
            finally:
                elapsed = time.perf_counter() - start
                if path not in {"/livez", "/readyz", "/__gateway/prometheus"}:
                    prometheus.requests.labels(operation, status).inc()
                    prometheus.duration.labels(operation).observe(elapsed)
                if trace:
                    trace.set_attribute("http.response.status_code", status)

        duration_ms = int(elapsed * 1000)
        log_fn = logger.error if response.status_code >= 500 else logger.info

        log_fn(
            "request_completed",
            method=request.method,
            operation=operation,
            status_code=response.status_code,
            duration_ms=duration_ms,
            request_id=request_id,
        )

        response.headers["x-response-time-ms"] = str(duration_ms)
        return response
