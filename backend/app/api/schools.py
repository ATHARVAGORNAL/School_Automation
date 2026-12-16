from fastapi import APIRouter, Depends, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from app.core.errors import api_error
from app.core.permissions import TenantContext, get_current_tenant, require_permission
from app.core.roles import Permission, ROLE_PERMISSIONS
from app.database.session import get_db
from app.models import Role, SchoolMembership, User
from app.schemas.auth import MembershipCreateRequest, MembershipResponse, PermissionsResponse, SchoolResponse, SchoolUpdateRequest
from app.services.auth import normalize_email

router = APIRouter(prefix="/schools", tags=["schools"])


@router.get("/current", response_model=SchoolResponse)
def get_current_school(context: TenantContext = Depends(require_permission(Permission.SCHOOL_READ))):
    return context.school


@router.patch("/current", response_model=SchoolResponse)
def update_current_school(
    payload: SchoolUpdateRequest,
    context: TenantContext = Depends(require_permission(Permission.SCHOOL_MANAGE)),
    db: Session = Depends(get_db),
):
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(context.school, field, normalize_email(str(value)) if field == "email" and value else value)
    db.commit()
    db.refresh(context.school)
    return context.school


@router.get("/current/memberships", response_model=list[MembershipResponse])
def list_school_memberships(
    context: TenantContext = Depends(require_permission(Permission.MEMBERSHIP_MANAGE)),
    db: Session = Depends(get_db),
):
    memberships = (
        db.query(SchoolMembership)
        .options(joinedload(SchoolMembership.user), joinedload(SchoolMembership.role))
        .filter(SchoolMembership.school_id == context.school.id)
        .order_by(SchoolMembership.created_at.asc())
        .all()
    )
    return [
        MembershipResponse(
            id=membership.id,
            school_id=membership.school_id,
            user_id=membership.user_id,
            user_name=membership.user.full_name,
            email=membership.user.email,
            role_code=membership.role.code,
            role_name=membership.role.name,
            status=membership.status,
        )
        for membership in memberships
    ]


@router.post("/current/memberships", response_model=MembershipResponse, status_code=status.HTTP_201_CREATED)
def add_school_membership(
    payload: MembershipCreateRequest,
    context: TenantContext = Depends(require_permission(Permission.MEMBERSHIP_MANAGE)),
    db: Session = Depends(get_db),
):
    user = db.query(User).filter(User.email == normalize_email(str(payload.email)), User.is_active.is_(True)).one_or_none()
    if user is None:
        raise api_error(404, "user_not_found", "No active user exists for this email address.")
    role = db.query(Role).filter(Role.code == payload.role_code).one_or_none()
    if role is None:
        raise api_error(422, "role_not_found", "Requested role is not available.")
    existing = db.query(SchoolMembership).filter(
        SchoolMembership.school_id == context.school.id,
        SchoolMembership.user_id == user.id,
    ).one_or_none()
    if existing is not None:
        raise api_error(409, "membership_exists", "This user already has a membership in the school.")
    membership = SchoolMembership(
        school_id=context.school.id,
        user_id=user.id,
        role_id=role.id,
        status="active",
    )
    db.add(membership)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise api_error(409, "membership_exists", "This user already has a membership in the school.")
    db.refresh(membership)
    return MembershipResponse(
        id=membership.id,
        school_id=membership.school_id,
        user_id=membership.user_id,
        user_name=user.full_name,
        email=user.email,
        role_code=role.code,
        role_name=role.name,
        status=membership.status,
    )


@router.get("/current/permissions", response_model=PermissionsResponse)
def current_school_permissions(context: TenantContext = Depends(get_current_tenant)):
    permissions = sorted(permission.value for permission in ROLE_PERMISSIONS.get(context.role_code, frozenset()))
    return PermissionsResponse(school_id=context.school.id, role_code=context.role_code, permissions=permissions)
