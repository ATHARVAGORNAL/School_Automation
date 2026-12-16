# Authentication, tenancy, and permissions

## Authentication flow

`POST /api/v1/auth/register` creates a school, a global user account, and the user's first active `SCHOOL_ADMIN` membership in one database transaction. Passwords are Argon2 hashes. Email is trimmed and lowercased before lookup and persistence.

`POST /api/v1/auth/login` returns a short-lived bearer access token and sets a refresh cookie. The frontend keeps the access token in memory. `POST /api/v1/auth/refresh` rotates the refresh token and sets a new CSRF cookie. Only a SHA-256 digest of each refresh token is stored. Reuse of a rotated token revokes active tokens in its family. Logout revokes the presented refresh token and clears both cookies. Password change and reset completion revoke all active sessions for the user.

The reset request response is deliberately identical whether or not an account exists. Reset-token storage and completion are implemented, but a mail delivery adapter is not configured yet; therefore deployments must connect a trusted delivery provider before end users can receive reset links. The API never returns or logs reset tokens.

## Cookies and CSRF

The refresh cookie is HttpOnly, scoped to `/api/v1/auth`, and uses configurable SameSite and Secure attributes. The CSRF cookie is readable by the frontend and paired with `X-CSRF-Token` on refresh and logout. Origin checks reject origins outside `CORS_ORIGINS` when an Origin header is present. Cookie settings are configured by `AUTH_COOKIE_SECURE`, `AUTH_COOKIE_SAMESITE`, `AUTH_REFRESH_COOKIE_NAME`, and `AUTH_CSRF_COOKIE_NAME`.

For local HTTP development, `AUTH_COOKIE_SECURE=false` is required. Production must use HTTPS, `AUTH_COOKIE_SECURE=true`, a unique high-entropy `JWT_SECRET_KEY` of at least 32 characters, and an explicit `CORS_ORIGINS` list. `SameSite=None` requires secure cookies. Refresh and password-reset lifetimes, JWT algorithm, and authentication rate limits are configurable in `.env.example`.

## Tenant context

Protected school endpoints require a valid bearer access token and `X-School-ID`. The header is a workspace selector, not authorization. `get_current_tenant` joins the requested school to the authenticated user's active membership and active school, then provides the verified school and role as a `TenantContext`. Missing context returns 400, a nonexistent workspace returns 404, and a workspace without an active membership returns 403. Future school-owned repository queries must require this context and include its `school.id` in all reads, updates, and deletes.

RLS is deferred until transaction- and pool-safe tenant context initialization is designed. Application-level tenant checks remain mandatory for every future school-owned route.

## Role permission matrix

| Permission | School admin | Admissions coordinator | Teacher | Fee administrator |
| --- | --- | --- | --- | --- |
| Read school overview | Yes | Yes | Yes | Yes |
| Manage school settings | Yes | No | No | No |
| Manage memberships | Yes | No | No | No |
| Read/write admissions | Yes | Yes | No | No |
| Read/write academics | Yes | No | Yes | No |
| Read/write fees | Yes | No | No | Yes |

The permission catalog is centralized in `backend/app/core/roles.py`; backend endpoints use `require_permission`. Frontend route and navigation restrictions are usability controls only and do not replace backend authorization. Class assignments and more granular record-level scopes will be added with their respective modules.

## API examples

Register an initial workspace administrator:

```http
POST /api/v1/auth/register
Content-Type: application/json

{
  "school_name": "North Campus",
  "full_name": "Asha Admin",
  "email": "asha@example.com",
  "password": "a-long-unique-passphrase"
}
```

The response contains a user summary, memberships, a bearer access token, token type, and expiry. Refresh and CSRF cookies are set in response headers; do not copy or log their values.

Example response body (token shortened here):

```json
{
  "user": { "id": "<user-uuid>", "full_name": "Asha Admin", "email": "asha@example.com", "phone": null, "is_active": true, "is_verified": false, "last_login": null },
  "memberships": [
    { "id": "<membership-uuid>", "school_id": "<school-uuid>", "school_name": "North Campus", "school_slug": "north-campus", "role_code": "SCHOOL_ADMIN", "role_name": "School Admin", "status": "active" }
  ],
  "access_token": "<short-lived-jwt>",
  "token_type": "bearer",
  "expires_in": 900
}
```

Read the selected workspace:

```http
GET /api/v1/schools/current
Authorization: Bearer <short-lived-access-token>
X-School-ID: <school-uuid-from-membership>
```

Rotate a session:

```http
POST /api/v1/auth/refresh
X-CSRF-Token: <value-from-CSRF-cookie>
Cookie: schoolflow_refresh=<HttpOnly-cookie>; schoolflow_csrf=<CSRF-cookie>
```

API errors use a stable envelope such as `{"error":{"code":"school_access_denied","message":"You do not have active access to this school."}}`. Validation errors include a `details` array.
