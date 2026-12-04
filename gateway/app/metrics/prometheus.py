"""Low-cardinality HTTP metrics with no user, workspace, path or prompt labels."""

from prometheus_client import CollectorRegistry, Counter, Histogram, generate_latest
from prometheus_client.exposition import CONTENT_TYPE_LATEST
from prometheus_client.core import GaugeMetricFamily
from starlette.responses import Response
from fastapi import HTTPException
from app.health.runtime import queue_stats
from shared.auth.foundation.store import pool

registry = CollectorRegistry()
requests = Counter("axios_http_requests_total", "Gateway responses", ["operation", "status"], registry=registry)
duration = Histogram(
    "axios_http_request_seconds", "Gateway latency", ["operation"],
    buckets=(0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10, 30, 60),
    registry=registry,
)


class Dependencies:
    def collect(self):
        values = pool().get_stats() if pool.cache_info().currsize else {}
        database = GaugeMetricFamily("axios_database_pool", "Per-replica psycopg pool", labels=["state"])
        for key in ("pool_size", "pool_available", "requests_waiting", "pool_max"):
            if key in values:
                database.add_metric([key], values[key])
        yield database
        try:
            stats = queue_stats()
        except HTTPException:
            yield GaugeMetricFamily("axios_index_monitor_up", "Queue monitor connectivity", value=0)
            return
        if stats is not None:
            yield GaugeMetricFamily("axios_index_monitor_up", "Queue monitor connectivity", value=1)
            queue = GaugeMetricFamily("axios_index_jobs", "Durable ingestion jobs", labels=["state"])
            for key in ("pending", "running", "failed", "expired_leases"):
                queue.add_metric([key], stats[key])
            yield queue
            yield GaugeMetricFamily("axios_index_oldest_pending_seconds", "Age of oldest pending job", value=stats["oldest_pending_seconds"])


registry.register(Dependencies())


def scrape():
    return Response(generate_latest(registry), headers={"content-type": CONTENT_TYPE_LATEST})
