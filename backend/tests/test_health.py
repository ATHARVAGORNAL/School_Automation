from contextlib import nullcontext
from unittest.mock import Mock

from fastapi.testclient import TestClient
from sqlalchemy.exc import SQLAlchemyError

from app.main import app


def test_liveness_is_independent_of_external_services() -> None:
    response = TestClient(app).get("/api/v1/health/live")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_root_describes_api() -> None:
    response = TestClient(app).get("/")
    assert response.status_code == 200
    assert response.json()["docs"] == "/docs"


def test_readiness_returns_503_when_dependencies_are_unavailable(monkeypatch) -> None:
    def unavailable_database():
        raise SQLAlchemyError("database unavailable")

    monkeypatch.setattr("app.api.health.engine.connect", unavailable_database)
    monkeypatch.setattr(
        "app.api.health.Redis.from_url",
        lambda *args, **kwargs: Mock(ping=Mock(side_effect=OSError("redis unavailable"))),
    )

    response = TestClient(app).get("/api/v1/health/ready")
    assert response.status_code == 503
    assert response.json() == {
        "status": "degraded",
        "database": "unavailable",
        "redis": "unavailable",
    }


def test_readiness_returns_200_when_dependencies_are_available(monkeypatch) -> None:
    monkeypatch.setattr("app.api.health.engine.connect", lambda: nullcontext(Mock()))
    monkeypatch.setattr(
        "app.api.health.Redis.from_url",
        lambda *args, **kwargs: Mock(ping=Mock(return_value=True)),
    )

    response = TestClient(app).get("/api/v1/health/ready")
    assert response.status_code == 200
    assert response.json() == {
        "status": "ok",
        "database": "ok",
        "redis": "ok",
    }
