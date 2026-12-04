"""
Axios.ai — Enterprise API Gateway
FastAPI Application Entrypoint.

Startup sequence (lifespan):
  1. Configure structured logging
  2. Load services.yaml configuration
  3. Initialise StaticServiceRegistry
  4. Create ProxyEngine (opens httpx connection pool)
  5. Create CircuitBreaker, MetricsCollector
  6. Create GatewayRouter (wires all modules together)
  7. Start HealthManager background task
  8. Attach GatewayRouter to app.state

Shutdown sequence (lifespan teardown):
  1. Stop HealthManager (cancels background task)
  2. Close ProxyEngine (drains connection pool)

Middleware order (outermost to innermost):
  CORSMiddleware
  RequestIDMiddleware       ← generates request_id / correlation_id
  SecurityHeadersMiddleware ← injects security headers
  LoggingMiddleware         ← structured entry + exit logs
  Authority                ← realm, tenant, Redis rate limits and PostgreSQL quotas
"""

from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import services_config, settings
from app.core.logging import get_logger, setup_logging
from app.health.manager import HealthManager
from app.metrics.collector import MetricsCollector
from app.middleware.logging_mw import LoggingMiddleware
from app.middleware.body_limit import BodyLimit
from app.health.runtime import queue_stats, router as runtime_router
from app.metrics.prometheus import scrape
from shared.telemetry import start
import os
from app.policy.authority import Authority, console_origins
from shared.auth.foundation.routes import router as foundation_router
from app.middleware.request_id import RequestIDMiddleware
from app.middleware.security_headers import SecurityHeadersMiddleware
from app.policy.circuit_breaker import CircuitBreaker
from app.proxy.engine import ProxyEngine
from app.registry.static import StaticServiceRegistry
from app.router.gateway_router import GatewayRouter, router

logger = get_logger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    # ── Startup ────────────────────────────────────────────────────────────
    # Standalone gateway launches also accept these gateway-owned settings
    # from the local GatewaySettings dotenv file.
    for key, secret in (("AXIOS_RUNTIME_DSN", settings.axios_runtime_dsn), ("AXIOS_REDIS_URL", settings.axios_redis_url), ("AXIOS_SERVICE_KEY_VOICE", settings.axios_service_key_voice)):
        if secret is not None:
            os.environ.setdefault(key, secret.get_secret_value())
    if settings.is_production:
        from urllib.parse import urlsplit
        from psycopg.conninfo import conninfo_to_dict
        from shared.auth.foundation.provider import configuration

        origins = console_origins()
        if not origins or any(urlsplit(origin).scheme != "https" for origin in origins):
            raise RuntimeError("Production Console origins must use HTTPS")
        if settings.debug or len(os.getenv("AXIOS_OPERATOR_KEY", "")) < 32:
            raise RuntimeError("Production requires debug off and a dedicated operator credential")
        if not os.getenv("AXIOS_REDIS_URL", "").startswith("rediss://"):
            raise RuntimeError("Production Redis must use TLS")
        if conninfo_to_dict(os.getenv("AXIOS_RUNTIME_DSN", "")).get("sslmode") != "verify-full":
            raise RuntimeError("Production PostgreSQL must verify the server certificate")
        if os.getenv("AXIOS_OBJECT_BACKEND") != "s3" or not os.getenv("AXIOS_OBJECT_BUCKET"):
            raise RuntimeError("Production requires a private object bucket")
        for realm in ("organizational", "evaluation"):
            prefix, _ = configuration(realm)
            if not os.getenv(prefix + "API_KEY"):
                raise RuntimeError("Production WorkOS credentials must be configured")
    log_provider = setup_logging(debug=settings.debug)
    trace_provider = start("axios-gateway")
    logger.info(
        "gateway_starting",
        environment=settings.environment,
        port=settings.gateway_port,
    )

    registry = StaticServiceRegistry(services_config)
    proxy = ProxyEngine()

    circuit_breaker = CircuitBreaker()
    metrics = MetricsCollector()
    health_manager = HealthManager(registry, services_config)

    gateway_router = GatewayRouter(
        config=services_config,
        registry=registry,
        proxy=proxy,
        circuit_breaker=circuit_breaker,
        metrics=metrics,
        health_manager=health_manager,
    )

    app.state.metrics = metrics
    app.state.gateway_router = gateway_router

    if settings.health_check_enabled:
        await health_manager.start()

    logger.info("gateway_ready")
    try:
        yield
    finally:
        await health_manager.stop()
        await proxy.close()
        from shared.auth.foundation.store import pool
        if pool.cache_info().currsize:
            pool().close()
            pool.cache_clear()
        if trace_provider:
            trace_provider.shutdown()
        if log_provider:
            log_provider.shutdown()


app = FastAPI(
    title="Axios.ai — Enterprise API Gateway",
    version="1.0.0",
    description=(
        "Single entry point for all Axios.ai microservice traffic. "
        "Handles routing, rate limiting, circuit breaking, retries, "
        "health checks, and observability."
    ),
    docs_url="/__gateway/docs",
    redoc_url="/__gateway/redoc",
    openapi_url="/__gateway/openapi.json",
    lifespan=lifespan,
)

# ── Middleware registration (order matters: outer → inner) ─────────────────

app.add_middleware(Authority)
app.add_middleware(BodyLimit)
app.add_middleware(LoggingMiddleware)
app.add_middleware(RequestIDMiddleware)
app.add_middleware(SecurityHeadersMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=sorted(console_origins()),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

from shared.knowledge.routes import router as knowledge_router
from shared.knowledge.chat import router as knowledge_chat
from shared.operations.routes import router as operations_router
from shared.integrations.routes import router as integrations_router
from shared.workspace_services.issues import router as issues_router
from shared.workspace_services.notifications import router as notifications_router
from shared.workspace_services.voice import router as voice_router
from shared.workspace_services.rtc import router as voice_rtc_router
from shared.integrations.connectors import router as connectors_router
from shared.integrations.metadata import router as metadata_router


@app.get("/__gateway/knowledge/ready", include_in_schema=False)
def knowledge_ready():
    from shared.auth.foundation.store import pool, transaction
    from shared.knowledge.objects import check_storage
    from fastapi import HTTPException
    with transaction() as db:
        db.execute("select id from knowledge.models limit 1")
    queue = queue_stats()
    try:
        check_storage()
    except Exception:
        raise HTTPException(503, "Private storage unavailable") from None
    return {"status": "ready", "queue": queue, "database_pool": pool().get_stats()}


app.add_api_route("/__gateway/prometheus", scrape, methods=["GET"], include_in_schema=False)
app.include_router(runtime_router)
app.include_router(knowledge_chat)
app.include_router(knowledge_router)
app.include_router(foundation_router)
app.include_router(operations_router)
app.include_router(integrations_router)
app.include_router(connectors_router)
app.include_router(metadata_router)
app.include_router(issues_router)
app.include_router(notifications_router)
app.include_router(voice_router)
app.include_router(voice_rtc_router)
app.include_router(router)


@app.get("/", include_in_schema=False)
async def root():
    return {
        "service": "Axios.ai API Gateway",
        "version": "1.0.0",
        "environment": settings.environment,
        "health": "/__gateway/health",
        "routes": "/__gateway/routes",
        "metrics": "/__gateway/metrics",
        "docs": "/__gateway/docs",
    }
