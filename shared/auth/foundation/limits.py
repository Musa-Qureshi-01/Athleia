import hashlib
import os
from functools import lru_cache
from threading import Lock
from time import monotonic

from fastapi import HTTPException
from redis import Redis, RedisError
from shared.auth.foundation.store import pool, transaction
from shared.telemetry import span

# Preserve the policy order. Once a scope rejects the request, later scopes
# are not incremented. Earlier increments still record the attempt.
SCRIPT = """
for i, key in ipairs(KEYS) do
    local n = redis.call('INCR', key)
    if n == 1 then redis.call('EXPIRE', key, ARGV[(i - 1) * 2 + 1]) end
    if n > tonumber(ARGV[(i - 1) * 2 + 2]) then return i end
end
return 0
"""

_edge_lock = Lock()
_edge_policy = None


@lru_cache(maxsize=1)
def backend():
    url = os.getenv("AXIOS_REDIS_URL")
    if not url:
        raise HTTPException(503, "Rate limiter unavailable")
    return Redis.from_url(
        url, socket_connect_timeout=2, socket_timeout=2, max_connections=32,
        health_check_interval=30,
    )


def enforce(db, scopes):
    _enforce({
        r["category"]: r
        for r in db.execute("select * from governance.rate_limit_policies")
    }, scopes)


def enforce_credential_ingress(request_id, ip):
    """Briefly reuse global IP policy. Every identity and resource check stays live."""
    global _edge_policy
    runtime_pool = pool()
    entry = _edge_policy
    if entry is None or entry[0] is not runtime_pool or entry[1] <= monotonic():
        with _edge_lock:
            entry = _edge_policy
            if entry is None or entry[0] is not runtime_pool or entry[1] <= monotonic():
                with transaction(request_id) as db:
                    rows = db.execute("""select category,max_requests,seconds
                        from governance.rate_limit_policies where category in ('authenticated_edge','public')""")
                    policies = {row["category"]: row for row in rows}
                entry = (runtime_pool, monotonic() + 5, policies)
                if "authenticated_edge" in policies:
                    _edge_policy = entry
    _enforce(entry[2], [("authenticated_edge", ip)])


def _enforce(policies, scopes):
    keys, categories, windows, bounds = [], [], [], []
    for category, subject in scopes:
        policy = policies.get(category)
        if policy is None and category == "authenticated_edge":
            # Older staging schemas keep the existing lower IP limit.
            category = "public"
            policy = policies.get(category)
        if not policy:
            raise HTTPException(503, "Rate policy unavailable")
        digest = hashlib.sha256(str(subject).encode()).hexdigest()
        keys.append(f"axios:v1:{category}:{digest}")
        categories.append(category)
        windows.append(policy["seconds"])
        bounds.extend((policy["seconds"], policy["max_requests"]))
    try:
        with span("redis.admission") as trace:
            denied = backend().eval(SCRIPT, len(keys), *keys, *bounds)
            if denied and trace:
                trace.set_attribute("axios.rate_limit.scope", categories[denied - 1])
    except RedisError:
        raise HTTPException(503, "Rate limiter unavailable") from None
    if denied:
        raise HTTPException(
            429,
            "Rate limit reached",
            headers={"Retry-After": str(windows[denied - 1])},
        )
