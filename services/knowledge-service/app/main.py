"""FastAPI Main Entrypoint for Axios Enterprise Knowledge Service.
"""

import os
import threading
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.api.v1.packages_router import router as knowledge_router
from app.core.config import settings
from app.core.logging import logger, setup_logging
from app.repositories.sqlalchemy_repository import repository


@asynccontextmanager
async def lifespan(app: FastAPI):
    setup_logging()
    logger.info("service_starting", service="knowledge-service", port=8005)
    await repository.init_db()
    logger.info("database_initialized", service="knowledge-service")
    stop = threading.Event()
    thread = None
    if os.getenv("AXIOS_GRAPH_DSN"):
        from app.graph.worker import serve
        thread = threading.Thread(target=serve, args=(stop,), daemon=True, name="graph-sync")
        thread.start()
    try:
        yield
    finally:
        stop.set()
        if thread:
            thread.join(timeout=5)
    logger.info("service_stopping", service="knowledge-service")


app = FastAPI(
    title=settings.PROJECT_NAME,
    openapi_url="/api/v1/knowledge/openapi.json",
    docs_url="/api/v1/knowledge/docs",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

if os.getenv("AXIOS_NEO4J_URI"):
    from app.graph.api import router as graph_router
    app.include_router(graph_router)
app.include_router(knowledge_router, prefix=settings.API_V1_STR)


@app.get("/health", tags=["Health"])
@app.get("/__gateway/health", tags=["Health"])
async def health_check():
    """Health check endpoint for API Gateway poller."""
    return {
        "status": "healthy",
        "service": "knowledge-service",
        "version": "1.0.0",
        "database": "online",
        "format_adapters": ["okf_v1.0", "markdown_frontmatter", "canonical_json"],
    }



from shared.service_boundary import ServiceBoundary
app.add_middleware(ServiceBoundary, service="knowledge")

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app.main:app", host="0.0.0.0", port=8005, reload=True)
