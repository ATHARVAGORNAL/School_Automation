import hashlib

from fastapi import Request
from redis import Redis
from redis.exceptions import RedisError

from app.core.config import settings
from app.core.errors import api_error


def _redis() -> Redis:
    return Redis.from_url(settings.redis_url, socket_connect_timeout=1, socket_timeout=1)


def enforce_auth_rate_limit(action: str, request: Request, identity: str, limit: int | None = None) -> None:
    identity_digest = hashlib.sha256(identity.strip().lower().encode("utf-8")).hexdigest()[:24]
    client_ip = request.client.host if request.client else "unknown"
    key = f"schoolflow:auth-rate:{action}:{client_ip}:{identity_digest}"
    max_requests = limit or settings.login_rate_limit
    try:
        client = _redis()
        try:
            pipeline = client.pipeline()
            pipeline.incr(key)
            pipeline.expire(key, settings.rate_limit_window_seconds)
            count, _ = pipeline.execute()
        finally:
            client.close()
    except RedisError:
        raise api_error(503, "rate_limit_unavailable", "Authentication is temporarily unavailable.")
    if count > max_requests:
        raise api_error(429, "rate_limited", "Too many attempts. Try again later.")
