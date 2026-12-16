from datetime import UTC, datetime
import hmac
import re
import secrets

from fastapi import APIRouter, Depends, Header, Request, Response, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from app.core.config import settings
from app.core.errors import api_error
from app.database.session import get_db
from app.models import PasswordResetToken, RefreshToken, Role, School, SchoolMembership, User
from app.schemas.auth import (
    AuthResponse,
    CurrentUserResponse,
    LoginRequest,
    PasswordChangeRequest,
    PasswordResetCompleteRequest,
    PasswordResetRequest,
    RegisterRequest,
    UserSummary,
)
from app.services.auth import get_current_user, make_school_slug, normalize_email
from app.services.rate_limit import enforce_auth_rate_limit
from app.services.security import (
    as_utc,
    create_access_token,
    digest_token,
    hash_password,
    issue_password_reset_row,
    issue_refresh_row,
    make_raw_token,
    verify_password,
)

router = APIRouter(prefix="/auth", tags=["authentication"])
_DUMMY_PASSWORD_HASH = hash_password("this-is-not-a-real-user-password")


def _client_key(request: Request) -> str:
    return request.client.host if request.client else "unknown"


def _serialize_current_user(db: Session, user: User) -> dict:
    memberships = (
        db.query(SchoolMembership)
        .options(joinedload(SchoolMembership.school), joinedload(SchoolMembership.role))
        .filter(SchoolMembership.user_id == user.id, SchoolMembership.status == "active")
        .order_by(SchoolMembership.created_at.asc())
        .all()
    )
    return {
        "user": UserSummary(
            id=user.id,
            full_name=user.full_name,
            email=user.email,
            phone=user.phone,
            is_active=user.is_active,
            is_verified=user.is_verified,
            last_login=user.last_login,
        ),
        "memberships": [
            {
                "id": membership.id,
                "school_id": membership.school_id,
                "school_name": membership.school.name,
                "school_slug": membership.school.slug,
                "role_code": membership.role.code,
                "role_name": membership.role.name,
                "status": membership.status,
            }
            for membership in memberships
        ],
    }


def _auth_payload(db: Session, user: User, family_id, access_token: str, expires_in: int) -> dict:
    return {
        **_serialize_current_user(db, user),
        "access_token": access_token,
        "token_type": "bearer",
        "expires_in": expires_in,
    }


def _set_session_cookies(response: Response, refresh_token: str) -> None:
    secure = settings.secure_auth_cookies
    same_site = settings.auth_cookie_samesite
    response.set_cookie(
        key=settings.auth_refresh_cookie_name,
        value=refresh_token,
        max_age=settings.refresh_token_days * 24 * 60 * 60,
        httponly=True,
        secure=secure,
        samesite=same_site,
        path=f"{settings.api_prefix}/auth",
    )
    response.set_cookie(
        key=settings.auth_csrf_cookie_name,
        value=secrets.token_urlsafe(32),
        max_age=settings.refresh_token_days * 24 * 60 * 60,
        httponly=False,
        secure=secure,
        samesite=same_site,
        path="/",
    )


def _clear_session_cookies(response: Response) -> None:
    secure = settings.secure_auth_cookies
    same_site = settings.auth_cookie_samesite
    response.delete_cookie(settings.auth_refresh_cookie_name, path=f"{settings.api_prefix}/auth", secure=secure, httponly=True, samesite=same_site)
    response.delete_cookie(settings.auth_csrf_cookie_name, path="/", secure=secure, httponly=False, samesite=same_site)


def _verify_csrf(request: Request, csrf_header: str | None) -> None:
    csrf_cookie = request.cookies.get(settings.auth_csrf_cookie_name)
    if not csrf_cookie or not csrf_header or not hmac.compare_digest(csrf_cookie, csrf_header):
        raise api_error(403, "csrf_validation_failed", "CSRF validation failed.")
    origin = request.headers.get("origin")
    if origin and origin not in settings.allowed_origins:
        raise api_error(403, "origin_not_allowed", "Request origin is not allowed.")


def _issue_session(db: Session, user: User):
    family_id = __import__("uuid").uuid4()
    raw_refresh, refresh_row = issue_refresh_row(user.id, family_id)
    db.add(refresh_row)
    access = create_access_token(user, family_id)
    return family_id, raw_refresh, access


@router.post("/register", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, request: Request, response: Response, db: Session = Depends(get_db)):
    enforce_auth_rate_limit("register", request, _client_key(request), settings.registration_rate_limit)
    email = normalize_email(str(payload.email))
    slug = payload.school_slug or make_school_slug(payload.school_name)
    school = School(
        name=payload.school_name.strip(),
        slug=slug,
        email=normalize_email(str(payload.school_email)) if payload.school_email else None,
        phone=payload.phone,
        address=payload.address,
        timezone=payload.timezone,
        academic_year=payload.academic_year,
    )
    user = User(full_name=payload.full_name.strip(), email=email, password_hash=hash_password(payload.password))
    try:
        db.add_all([school, user])
        db.flush()
        admin_role = db.query(Role).filter(Role.code == "SCHOOL_ADMIN").one_or_none()
        if admin_role is None:
            raise api_error(503, "roles_not_seeded", "School roles are not initialized. Apply database migrations.")
        db.add(SchoolMembership(school_id=school.id, user_id=user.id, role_id=admin_role.id, status="active"))
        family_id, raw_refresh, access = _issue_session(db, user)
        db.commit()
    except IntegrityError:
        db.rollback()
        raise api_error(409, "account_or_slug_exists", "An account or school workspace with these details already exists.")
    except Exception:
        db.rollback()
        raise
    _set_session_cookies(response, raw_refresh)
    return _auth_payload(db, user, family_id, access, settings.access_token_minutes * 60)


@router.post("/login", response_model=AuthResponse)
def login(payload: LoginRequest, request: Request, response: Response, db: Session = Depends(get_db)):
    email = normalize_email(str(payload.email))
    enforce_auth_rate_limit("login", request, f"{_client_key(request)}:{email}", settings.login_rate_limit)
    user = db.query(User).filter(User.email == email).one_or_none()
    valid_password = verify_password(payload.password, user.password_hash if user else _DUMMY_PASSWORD_HASH)
    if user is None or not user.is_active or not valid_password:
        raise api_error(401, "invalid_credentials", "Email or password is incorrect.")
    user.last_login = datetime.now(UTC)
    family_id, raw_refresh, access = _issue_session(db, user)
    db.commit()
    _set_session_cookies(response, raw_refresh)
    return _auth_payload(db, user, family_id, access, settings.access_token_minutes * 60)


@router.post("/refresh", response_model=AuthResponse)
def refresh_session(
    request: Request,
    response: Response,
    csrf_header: str | None = Header(default=None, alias="X-CSRF-Token"),
    db: Session = Depends(get_db),
):
    _verify_csrf(request, csrf_header)
    raw_token = request.cookies.get(settings.auth_refresh_cookie_name)
    if not raw_token:
        raise api_error(401, "refresh_token_missing", "Refresh session is missing or expired.")
    row = db.query(RefreshToken).filter(RefreshToken.token_hash == digest_token(raw_token)).with_for_update().one_or_none()
    if row is None:
        raise api_error(401, "refresh_token_invalid", "Refresh session is invalid or expired.")
    now = datetime.now(UTC)
    if row.revoked_at is not None:
        db.query(RefreshToken).filter(RefreshToken.family_id == row.family_id, RefreshToken.revoked_at.is_(None)).update(
            {RefreshToken.revoked_at: now}, synchronize_session=False
        )
        db.commit()
        raise api_error(401, "refresh_token_reused", "This session was revoked after refresh-token reuse.")
    if as_utc(row.expires_at) <= now:
        row.revoked_at = now
        db.commit()
        raise api_error(401, "refresh_token_expired", "Refresh session is invalid or expired.")
    user = db.query(User).filter(User.id == row.user_id).one_or_none()
    if user is None or not user.is_active:
        db.query(RefreshToken).filter(RefreshToken.family_id == row.family_id, RefreshToken.revoked_at.is_(None)).update(
            {RefreshToken.revoked_at: now}, synchronize_session=False
        )
        db.commit()
        raise api_error(401, "account_inactive", "This account is not active.")
    raw_next, next_row = issue_refresh_row(user.id, row.family_id)
    row.revoked_at = now
    row.replaced_by_hash = next_row.token_hash
    db.add(next_row)
    access = create_access_token(user, row.family_id)
    db.commit()
    _set_session_cookies(response, raw_next)
    return _auth_payload(db, user, row.family_id, access, settings.access_token_minutes * 60)


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(
    request: Request,
    response: Response,
    csrf_header: str | None = Header(default=None, alias="X-CSRF-Token"),
    db: Session = Depends(get_db),
):
    _verify_csrf(request, csrf_header)
    raw_token = request.cookies.get(settings.auth_refresh_cookie_name)
    if raw_token:
        row = db.query(RefreshToken).filter(RefreshToken.token_hash == digest_token(raw_token)).one_or_none()
        if row and row.revoked_at is None:
            row.revoked_at = datetime.now(UTC)
            db.commit()
    _clear_session_cookies(response)
    response.status_code = status.HTTP_204_NO_CONTENT
    return response


@router.get("/me", response_model=CurrentUserResponse)
def current_user(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return _serialize_current_user(db, user)


@router.post("/password/change", status_code=status.HTTP_204_NO_CONTENT)
def change_password(
    payload: PasswordChangeRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not verify_password(payload.current_password, user.password_hash):
        raise api_error(400, "current_password_invalid", "Current password is incorrect.")
    user.password_hash = hash_password(payload.new_password)
    now = datetime.now(UTC)
    db.query(RefreshToken).filter(RefreshToken.user_id == user.id, RefreshToken.revoked_at.is_(None)).update(
        {RefreshToken.revoked_at: now}, synchronize_session=False
    )
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/password-reset/request", status_code=status.HTTP_202_ACCEPTED)
def request_password_reset(payload: PasswordResetRequest, request: Request, db: Session = Depends(get_db)):
    email = normalize_email(str(payload.email))
    enforce_auth_rate_limit("password-reset", request, f"{_client_key(request)}:{email}", settings.password_reset_rate_limit)
    user = db.query(User).filter(User.email == email, User.is_active.is_(True)).one_or_none()
    if user:
        _, reset_row = issue_password_reset_row(user.id)
        db.add(reset_row)
        db.commit()
    return {"message": "If that account is eligible, password-reset instructions will be sent."}


@router.post("/password-reset/complete", status_code=status.HTTP_204_NO_CONTENT)
def complete_password_reset(payload: PasswordResetCompleteRequest, db: Session = Depends(get_db)):
    row = db.query(PasswordResetToken).filter(PasswordResetToken.token_hash == digest_token(payload.token)).with_for_update().one_or_none()
    now = datetime.now(UTC)
    if row is None or row.used_at is not None or as_utc(row.expires_at) <= now:
        raise api_error(400, "reset_token_invalid", "Password-reset token is invalid or expired.")
    user = db.query(User).filter(User.id == row.user_id, User.is_active.is_(True)).one_or_none()
    if user is None:
        raise api_error(400, "reset_token_invalid", "Password-reset token is invalid or expired.")
    user.password_hash = hash_password(payload.new_password)
    row.used_at = now
    db.query(RefreshToken).filter(RefreshToken.user_id == user.id, RefreshToken.revoked_at.is_(None)).update(
        {RefreshToken.revoked_at: now}, synchronize_session=False
    )
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
