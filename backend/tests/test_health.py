from fastapi.testclient import TestClient

from app.main import app


def test_liveness_is_independent_of_external_services() -> None:
    response = TestClient(app).get("/api/v1/health/live")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_root_describes_api() -> None:
    response = TestClient(app).get("/")
    assert response.status_code == 200
    assert response.json()["docs"] == "/docs"
