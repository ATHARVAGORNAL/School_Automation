import uuid
from datetime import timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app import models
from app.core.roles import Permission, role_has_permission
from app.database.session import Base, get_db
from app.main import app
from app.services.security import create_access_token, digest_token


@pytest.fixture
def client(monkeypatch):
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    TestingSession = sessionmaker(bind=engine, autoflush=False, autocommit=False)
    with TestingSession() as db:
        for code, name in [
            ("SCHOOL_ADMIN", "School Administrator"),
            ("ADMISSIONS_COORDINATOR", "Admissions Coordinator"),
            ("TEACHER", "Teacher"),
            ("FEE_ADMINISTRATOR", "Fee Administrator"),
        ]:
            db.add(models.Role(code=code, name=name, description=name))
        db.commit()

    def override_get_db():
        with TestingSession() as db:
            yield db

    monkeypatch.setattr("app.api.auth.enforce_auth_rate_limit", lambda *args: None)
    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client, TestingSession
    app.dependency_overrides.clear()
    Base.metadata.drop_all(engine)
    engine.dispose()


def registration_payload(email="admin@example.com", slug="north-campus"):
    return {
        "school_name": "North Campus",
        "school_slug": slug,
        "school_email": "office@example.com",
        "full_name": "Asha Admin",
        "email": email,
        "password": "Strong-Phase1-Passphrase-2026",
    }


def test_registration_login_and_password_hash(client):
    http, session_factory = client
    registered = http.post("/api/v1/auth/register", json=registration_payload())
    assert registered.status_code == 201, registered.text
    data = registered.json()
    assert data["user"]["email"] == "admin@example.com"
    assert data["memberships"][0]["role_code"] == "SCHOOL_ADMIN"
    assert registered.cookies.get("schoolflow_refresh")
    assert "httponly" in registered.headers["set-cookie"].lower()

    with session_factory() as db:
        user = db.query(models.User).filter_by(email="admin@example.com").one()
        assert user.password_hash != registration_payload()["password"]
        assert user.password_hash.startswith("$argon2")
        token = db.query(models.RefreshToken).one()
        assert token.token_hash == digest_token(registered.cookies["schoolflow_refresh"])

    logged_in = http.post(
        "/api/v1/auth/login",
        json={"email": "ADMIN@example.com", "password": registration_payload()["password"]},
    )
    assert logged_in.status_code == 200
    assert http.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {logged_in.json()['access_token']}"},
    ).status_code == 200

    invalid = http.post(
        "/api/v1/auth/login",
        json={"email": "admin@example.com", "password": "wrong-password"},
    )
    assert invalid.status_code == 401


def test_refresh_rotation_replay_revokes_family_and_logout_requires_csrf(client):
    http, session_factory = client
    initial = http.post("/api/v1/auth/register", json=registration_payload())
    old_refresh = initial.cookies["schoolflow_refresh"]
    csrf = http.cookies.get("schoolflow_csrf")
    old_access = initial.json()["access_token"]

    rotated = http.post("/api/v1/auth/refresh", headers={"X-CSRF-Token": csrf})
    assert rotated.status_code == 200, rotated.text
    new_access = rotated.json()["access_token"]
    assert new_access != old_access
    csrf = http.cookies.get("schoolflow_csrf")

    # Replay the previous secret after rotation; the full family is revoked.
    http.cookies.set("schoolflow_refresh", old_refresh, path="/api/v1/auth")
    replay = http.post("/api/v1/auth/refresh", headers={"X-CSRF-Token": csrf})
    assert replay.status_code == 401
    assert http.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {new_access}"}).status_code == 401

    second = TestClient(app)
    second.cookies.set("schoolflow_csrf", csrf)
    response = second.post("/api/v1/auth/logout")
    assert response.status_code == 403

    with session_factory() as db:
        assert all(row.revoked_at is not None for row in db.query(models.RefreshToken).all())


def test_tenant_isolation_and_role_permissions(client):
    http, session_factory = client
    created = http.post("/api/v1/auth/register", json=registration_payload())
    user = created.json()["user"]
    first_school = uuid.UUID(created.json()["memberships"][0]["school_id"])
    with session_factory() as db:
        school = models.School(name="Second Campus", slug="second-campus")
        teacher = db.query(models.Role).filter_by(code="TEACHER").one()
        db.add(school)
        db.flush()
        db.add(models.SchoolMembership(school_id=school.id, user_id=uuid.UUID(user["id"]), role_id=teacher.id))
        db.commit()
        second_school = school.id

    access = created.json()["access_token"]
    headers = {"Authorization": f"Bearer {access}", "X-School-ID": str(first_school)}
    assert http.get("/api/v1/schools/current", headers=headers).status_code == 200
    assert http.get("/api/v1/schools/current/memberships", headers=headers).status_code == 200

    tenant_headers = {"Authorization": f"Bearer {access}", "X-School-ID": str(second_school)}
    assert http.get("/api/v1/schools/current", headers=tenant_headers).status_code == 200
    permissions = http.get("/api/v1/schools/current/permissions", headers=tenant_headers).json()
    assert permissions["role_code"] == "TEACHER"
    assert "academics:write" in permissions["permissions"]
    assert "fees:read" not in permissions["permissions"]

    assert http.get("/api/v1/schools/current").status_code == 401
    no_school = http.get("/api/v1/schools/current", headers={"Authorization": f"Bearer {access}"})
    assert no_school.status_code == 400
    unknown_school = http.get(
        "/api/v1/schools/current",
        headers={"Authorization": f"Bearer {access}", "X-School-ID": str(uuid.uuid4())},
    )
    assert unknown_school.status_code == 404

    assert role_has_permission("ADMISSIONS_COORDINATOR", Permission.ADMISSIONS_WRITE)
    assert not role_has_permission("ADMISSIONS_COORDINATOR", Permission.FEES_READ)
    assert not role_has_permission("TEACHER", Permission.MEMBERSHIP_MANAGE)
    assert role_has_permission("FEE_ADMINISTRATOR", Permission.FEES_WRITE)
    assert not role_has_permission("FEE_ADMINISTRATOR", Permission.ACADEMICS_WRITE)


def test_duplicate_registration_and_password_reset_response_is_generic(client):
    http, session_factory = client
    assert http.post("/api/v1/auth/register", json=registration_payload()).status_code == 201
    conflict = http.post(
        "/api/v1/auth/register",
        json=registration_payload(email="ADMIN@example.com", slug="different-campus"),
    )
    assert conflict.status_code == 409

    existing = http.post("/api/v1/auth/password-reset/request", json={"email": "admin@example.com"})
    missing = http.post("/api/v1/auth/password-reset/request", json={"email": "nobody@example.com"})
    assert existing.status_code == missing.status_code == 202
    assert existing.json() == missing.json()
    assert "token" not in existing.json()
    with session_factory() as db:
        reset = db.query(models.PasswordResetToken).one()
        assert reset.token_hash != ""
        assert len(reset.token_hash) == 64


def test_expired_and_invalid_access_tokens_and_inactive_accounts(client):
    http, session_factory = client
    created = http.post("/api/v1/auth/register", json=registration_payload())
    user_id = uuid.UUID(created.json()["user"]["id"])
    with session_factory() as db:
        user = db.query(models.User).filter_by(id=user_id).one()
        expired = create_access_token(user, uuid.uuid4(), expires_delta=timedelta(seconds=-1))

    expired_result = http.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {expired}"})
    invalid_result = http.get("/api/v1/auth/me", headers={"Authorization": "Bearer not-a-jwt"})
    assert expired_result.status_code == 401
    assert invalid_result.status_code == 401

    with session_factory() as db:
        db.query(models.User).filter_by(id=user_id).update({"is_active": False})
        db.commit()
    inactive_result = http.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {created.json()['access_token']}"},
    )
    inactive_login = http.post(
        "/api/v1/auth/login",
        json={"email": "admin@example.com", "password": registration_payload()["password"]},
    )
    assert inactive_result.status_code == inactive_login.status_code == 401


def test_cross_school_access_and_logout_revoke_session(client):
    http, session_factory = client
    created = http.post("/api/v1/auth/register", json=registration_payload())
    access = created.json()["access_token"]
    school_id = uuid.UUID(created.json()["memberships"][0]["school_id"])
    with session_factory() as db:
        other_school = models.School(name="Unrelated Campus", slug="unrelated-campus")
        db.add(other_school)
        db.commit()
        other_school_id = other_school.id

    denied = http.get(
        "/api/v1/schools/current",
        headers={"Authorization": f"Bearer {access}", "X-School-ID": str(other_school_id)},
    )
    assert denied.status_code == 403
    assert http.get(
        "/api/v1/schools/current",
        headers={"Authorization": f"Bearer {access}", "X-School-ID": str(school_id)},
    ).status_code == 200

    csrf = http.cookies.get("schoolflow_csrf")
    logged_out = http.post("/api/v1/auth/logout", headers={"X-CSRF-Token": csrf})
    assert logged_out.status_code == 204
    assert http.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {access}"}).status_code == 401
