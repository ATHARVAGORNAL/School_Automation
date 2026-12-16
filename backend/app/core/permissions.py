from collections.abc import Callable
from dataclasses import dataclass
import uuid

from fastapi import Depends, Header
from sqlalchemy.orm import Session

from app.core.errors import api_error
from app.core.roles import Permission, role_has_permission
from app.database.session import get_db
from app.models import School, SchoolMembership, User
from app.services.auth import get_current_user


@dataclass(frozen=True)
class TenantContext:
    user: User
    school: School
    membership: SchoolMembership
    role_code: str
    role_name: str


def get_current_tenant(
    user: User = Depends(get_current_user),
    school_id: uuid.UUID | None = Header(default=None, alias="X-School-ID"),
    db: Session = Depends(get_db),
) -> TenantContext:
    if school_id is None:
        raise api_error(400, "school_context_required", "Select a school workspace using X-School-ID.")
    membership = (
        db.query(SchoolMembership)
        .join(SchoolMembership.school)
        .join(SchoolMembership.role)
        .filter(
            SchoolMembership.school_id == school_id,
            SchoolMembership.user_id == user.id,
            SchoolMembership.status == "active",
            School.status == "active",
        )
        .one_or_none()
    )
    if membership is None:
        school_exists = db.query(School.id).filter(School.id == school_id).first()
        if school_exists is None:
            raise api_error(404, "school_not_found", "School workspace was not found.")
        raise api_error(403, "school_access_denied", "You do not have active access to this school.")
    return TenantContext(
        user=user,
        school=membership.school,
        membership=membership,
        role_code=membership.role.code,
        role_name=membership.role.name,
    )


def require_permission(permission: Permission) -> Callable[..., TenantContext]:
    def check(context: TenantContext = Depends(get_current_tenant)) -> TenantContext:
        if not role_has_permission(context.role_code, permission):
            raise api_error(403, "permission_denied", "Your school role does not allow this action.")
        return context

    return check
