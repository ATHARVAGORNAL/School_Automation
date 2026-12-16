from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "SchoolFlow API"
    app_env: str = "development"
    api_prefix: str = "/api/v1"
    database_url: str = "postgresql+psycopg://schoolflow:change-this-local-password@localhost:5432/schoolflow"
    redis_url: str = "redis://localhost:6379/0"
    jwt_secret_key: str = "development-only-change-me-please-32"
    jwt_algorithm: str = "HS256"
    access_token_minutes: int = 15
    refresh_token_days: int = 30
    password_reset_minutes: int = 30
    auth_cookie_secure: bool | None = None
    auth_cookie_samesite: Literal["lax", "strict", "none"] = "strict"
    auth_refresh_cookie_name: str = "schoolflow_refresh"
    auth_csrf_cookie_name: str = "schoolflow_csrf"
    login_rate_limit: int = 10
    registration_rate_limit: int = 5
    password_reset_rate_limit: int = 5
    rate_limit_window_seconds: int = 900
    cors_origins: str = "http://localhost:5173"

    model_config = SettingsConfigDict(
        env_file=Path(__file__).resolve().parents[3] / ".env",
        extra="ignore",
        case_sensitive=False,
    )

    @property
    def allowed_origins(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def secure_auth_cookies(self) -> bool:
        if self.auth_cookie_secure is not None:
            return self.auth_cookie_secure
        return self.app_env.lower() not in {"development", "dev", "test"}

    @model_validator(mode="after")
    def validate_auth_settings(self) -> "Settings":
        if self.access_token_minutes < 1 or self.refresh_token_days < 1 or self.password_reset_minutes < 1:
            raise ValueError("authentication token lifetimes must be positive")
        if self.rate_limit_window_seconds < 1:
            raise ValueError("RATE_LIMIT_WINDOW_SECONDS must be positive")
        if self.app_env.lower() not in {"development", "dev", "test"}:
            if len(self.jwt_secret_key) < 32 or self.jwt_secret_key.startswith("development-only-change-me"):
                raise ValueError("JWT_SECRET_KEY must be a unique, high-entropy secret of at least 32 characters")
            if self.auth_cookie_secure is False:
                raise ValueError("AUTH_COOKIE_SECURE must be enabled outside development")
        if self.auth_cookie_samesite == "none" and not self.secure_auth_cookies:
            raise ValueError("SameSite=None requires secure authentication cookies")
        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
