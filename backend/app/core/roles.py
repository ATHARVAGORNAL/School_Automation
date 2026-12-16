from enum import StrEnum


class Permission(StrEnum):
    SCHOOL_READ = "school:read"
    SCHOOL_MANAGE = "school:manage"
    MEMBERSHIP_MANAGE = "membership:manage"
    ADMISSIONS_READ = "admissions:read"
    ADMISSIONS_WRITE = "admissions:write"
    ACADEMICS_READ = "academics:read"
    ACADEMICS_WRITE = "academics:write"
    FEES_READ = "fees:read"
    FEES_WRITE = "fees:write"


ROLE_PERMISSIONS: dict[str, frozenset[Permission]] = {
    "SCHOOL_ADMIN": frozenset(Permission),
    "ADMISSIONS_COORDINATOR": frozenset({
        Permission.SCHOOL_READ,
        Permission.ADMISSIONS_READ,
        Permission.ADMISSIONS_WRITE,
    }),
    "TEACHER": frozenset({
        Permission.SCHOOL_READ,
        Permission.ACADEMICS_READ,
        Permission.ACADEMICS_WRITE,
    }),
    "FEE_ADMINISTRATOR": frozenset({
        Permission.SCHOOL_READ,
        Permission.FEES_READ,
        Permission.FEES_WRITE,
    }),
}


def role_has_permission(role_code: str, permission: Permission) -> bool:
    return permission in ROLE_PERMISSIONS.get(role_code, frozenset())
