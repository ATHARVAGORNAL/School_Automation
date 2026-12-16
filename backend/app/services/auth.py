from datetime import UTC, datetime
import re
import unicodedata
import uuid

import jwt
from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import exists
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.errors import api_error
from app.database.session import get_db
from app.models import RefreshToken, User
from app.services.security import as_utc

bearer_scheme = HTTPBearer(auto_error=False)


def normalize_email(email: str) -> str:
    return email.strip().lower()


def make_school_slug(name: str) -> str:
    ascii_name = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode("ascii").lower()
    slug = re.sub(r"[^a-z0-9]+", "-", ascii_name).strip("-")[:100].strip("-")
    if len(slug) < 3:
        raise api_error(422, "invalid_school_name", "School name must produce a valid workspace slug.")
    return slug


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise api_error(401, "authentication_required", "Sign in to continue.")
    try:
        claims = jwt.decode(credentials.credentials, settings.jwt_secret_key, algorithms=[settings.jwt_algorithm])
        if claims.get("typ") != "access":
            raise ValueError("wrong token type")
        user_id = uuid.UUID(claims["sub"])
        family_id = uuid.UUID(claims["sid"])
    except (jwt.InvalidTokenError, KeyError, TypeError, ValueError):
        raise api_error(401, "invalid_access_token", "Access token is invalid or expired.")

    now = datetime.now(UTC)
    active_session = db.query(exists().where(
        RefreshToken.family_id == family_id,
        RefreshToken.user_id == user_id,
        RefreshToken.revoked_at.is_(None),
        RefreshToken.expires_at > now,
    )).scalar()
    if not active_session:
        raise api_error(401, "session_revoked", "This session is no longer active.")
    user = db.query(User).filter(User.id == user_id).one_or_none()
    if user is None or not user.is_active:
        raise api_error(401, "account_inactive", "This account is not active.")
    return user
