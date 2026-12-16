from datetime import UTC, datetime, timedelta
import hashlib
import secrets
import uuid

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError, VerifyMismatchError

from app.core.config import settings
from app.models import PasswordResetToken, RefreshToken, User

_password_hasher = PasswordHasher(time_cost=2, memory_cost=19_456, parallelism=1)


def hash_password(password: str) -> str:
    return _password_hasher.hash(password)


def verify_password(password: str, encoded: str) -> bool:
    try:
        return _password_hasher.verify(encoded, password)
    except (VerifyMismatchError, VerificationError, InvalidHashError):
        return False


def digest_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def make_raw_token() -> str:
    return secrets.token_urlsafe(48)


def create_access_token(user: User, family_id: uuid.UUID, expires_delta: timedelta | None = None) -> str:
    now = datetime.now(UTC)
    expires = now + (expires_delta or timedelta(minutes=settings.access_token_minutes))
    claims = {
        "sub": str(user.id),
        "sid": str(family_id),
        "jti": str(uuid.uuid4()),
        "typ": "access",
        "iat": now,
        "exp": expires,
    }
    return jwt.encode(claims, settings.jwt_secret_key, algorithm=settings.jwt_algorithm)


def issue_refresh_row(user_id: uuid.UUID, family_id: uuid.UUID, raw_token: str | None = None) -> tuple[str, RefreshToken]:
    token = raw_token or make_raw_token()
    expires = datetime.now(UTC) + timedelta(days=settings.refresh_token_days)
    row = RefreshToken(
        user_id=user_id,
        family_id=family_id,
        token_hash=digest_token(token),
        expires_at=expires,
    )
    return token, row


def issue_password_reset_row(user_id: uuid.UUID, raw_token: str | None = None) -> tuple[str, PasswordResetToken]:
    token = raw_token or make_raw_token()
    expires = datetime.now(UTC) + timedelta(minutes=settings.password_reset_minutes)
    row = PasswordResetToken(user_id=user_id, token_hash=digest_token(token), expires_at=expires)
    return token, row


def as_utc(value: datetime) -> datetime:
    return value.replace(tzinfo=UTC) if value.tzinfo is None else value.astimezone(UTC)
