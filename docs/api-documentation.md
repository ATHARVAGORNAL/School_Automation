# API documentation

FastAPI OpenAPI is served at `/docs`. API routes are versioned under `/api/v1`.

## Health

- `GET /api/v1/health/live` checks that the process can respond.
- `GET /api/v1/health/ready` checks PostgreSQL and Redis and returns 503 if either required dependency is unavailable.

## Authentication

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/auth/register` | Create a school, initial administrator, membership, and session |
| POST | `/auth/login` | Authenticate with email/password and issue a session |
| POST | `/auth/refresh` | Rotate the HttpOnly refresh cookie; requires CSRF header |
| POST | `/auth/logout` | Revoke refresh session and clear cookies; requires CSRF header |
| GET | `/auth/me` | Return the authenticated user and active school memberships |
| POST | `/auth/password/change` | Change password and revoke active sessions |
| POST | `/auth/password-reset/request` | Request a reset using a non-enumerating response |
| POST | `/auth/password-reset/complete` | Complete a valid single-use reset and revoke sessions |

See [authentication, tenant isolation, permission roles, cookie configuration and sample requests](authentication.md).

## School workspace

All workspace routes require `Authorization: Bearer <access-token>` and an `X-School-ID` header. The API checks active membership before access; the header alone grants no access.

| Method | Path | Required permission | Purpose |
| --- | --- | --- | --- |
| GET | `/schools/current` | `school:read` | Read the selected workspace |
| PATCH | `/schools/current` | `school:manage` | Update workspace settings |
| GET | `/schools/current/memberships` | `membership:manage` | List workspace members |
| POST | `/schools/current/memberships` | `membership:manage` | Add an existing user in an allowed staff role |
| GET | `/schools/current/permissions` | Active membership | List the current role's permissions |

Errors use `{"error":{"code":"...","message":"..."}}`; request validation adds `details`. Missing authentication returns 401. Missing tenant selection returns 400, an unknown school returns 404, and a school without active membership or a required permission returns 403.
