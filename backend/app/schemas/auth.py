import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field, StringConstraints
from typing import Annotated


Password = Annotated[str, StringConstraints(min_length=12, max_length=128)]
Slug = Annotated[str, StringConstraints(min_length=3, max_length=100, pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$")]


class RegisterRequest(BaseModel):
    school_name: str = Field(min_length=2, max_length=200)
    school_slug: Slug | None = None
    school_email: EmailStr | None = None
    phone: str | None = Field(default=None, max_length=40)
    address: str | None = Field(default=None, max_length=500)
    timezone: str = Field(default="UTC", min_length=1, max_length=100)
    academic_year: str | None = Field(default=None, max_length=40)
    full_name: str = Field(min_length=2, max_length=200)
    email: EmailStr
    password: Password


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class PasswordChangeRequest(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: Password


class PasswordResetRequest(BaseModel):
    email: EmailStr


class PasswordResetCompleteRequest(BaseModel):
    token: str = Field(min_length=32, max_length=256)
    new_password: Password


class UserSummary(BaseModel):
    id: uuid.UUID
    full_name: str
    email: EmailStr
    phone: str | None
    is_active: bool
    is_verified: bool
    last_login: datetime | None


class MembershipSummary(BaseModel):
    id: uuid.UUID
    school_id: uuid.UUID
    school_name: str
    school_slug: str
    role_code: str
    role_name: str
    status: str


class CurrentUserResponse(BaseModel):
    user: UserSummary
    memberships: list[MembershipSummary]


class AuthResponse(CurrentUserResponse):
    access_token: str
    token_type: str = "bearer"
    expires_in: int


class SchoolResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
    slug: str
    email: str | None
    phone: str | None
    address: str | None
    timezone: str
    academic_year: str | None
    status: str
    created_at: datetime
    updated_at: datetime


class SchoolUpdateRequest(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=200)
    email: EmailStr | None = None
    phone: str | None = Field(default=None, max_length=40)
    address: str | None = Field(default=None, max_length=500)
    timezone: str | None = Field(default=None, min_length=1, max_length=100)
    academic_year: str | None = Field(default=None, max_length=40)


class MembershipCreateRequest(BaseModel):
    email: EmailStr
    role_code: str = Field(pattern=r"^(ADMISSIONS_COORDINATOR|TEACHER|FEE_ADMINISTRATOR)$")


class MembershipResponse(BaseModel):
    id: uuid.UUID
    school_id: uuid.UUID
    user_id: uuid.UUID
    user_name: str
    email: EmailStr
    role_code: str
    role_name: str
    status: str


class PermissionsResponse(BaseModel):
    school_id: uuid.UUID
    role_code: str
    permissions: list[str]
