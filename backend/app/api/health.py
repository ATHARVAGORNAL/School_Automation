from fastapi import APIRouter
from fastapi.responses import JSONResponse
from redis import Redis
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from app.core.config import settings
from app.database.session import engine

router = APIRouter(tags=["health"])


@router.get("/health/live")
def liveness() -> dict[str, str]:
    return {"status": "ok"}


@router.get("/health/ready", response_model=None)
def readiness() -> dict[str, str] | JSONResponse:
    engine_status = "ok"
    redis_status = "ok"
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
    except SQLAlchemyError:
        engine_status = "unavailable"
    try:
        Redis.from_url(settings.redis_url, socket_connect_timeout=1).ping()
    except Exception:
        redis_status = "unavailable"
    status = "ok" if engine_status == redis_status == "ok" else "degraded"
    body = {"status": status, "database": engine_status, "redis": redis_status}
    if status != "ok":
        return JSONResponse(status_code=503, content=body)
    return body
