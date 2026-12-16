# Database schema

PostgreSQL is the system of record. SQLAlchemy 2.x models and Alembic migrations live in `backend/app/models` and `backend/migrations`.

## Phase 1 tables

| Table | Purpose | Tenant relation and key rules |
| --- | --- | --- |
| `schools` | Workspace identity and settings | Unique URL-safe slug; status constrained to active, suspended, or inactive |
| `users` | Global person account and Argon2 password hash | Email is normalized at the API and protected by a case-insensitive unique index |
| `roles` | Built-in role catalog | Unique stable role code; seeded idempotently by migration |
| `school_memberships` | User-to-school access and role | Unique `(school_id, user_id)`; status constrained; role is scoped per school |
| `refresh_tokens` | Hashed refresh token sessions | Token hash unique; family id supports rotation and replay revocation |
| `password_reset_tokens` | Hashed, single-use reset tokens | Token hash unique; expiry and used time are stored |

Identifiers use UUIDs. Foreign keys cascade school and user membership/session cleanup; role deletion is restricted while memberships use it. Indexes support email lookup, role lookup, membership status by school or user, and session expiry/family queries.

## Tenant-owned future data

Each future school-owned table must include a non-null `school_id` foreign key. Repositories and endpoint services must derive and apply the tenant scope from the authenticated membership context for every read and write. The browser's `X-School-ID` selects a requested context only; the backend verifies the authenticated user's active membership before returning a `TenantContext`. Rows from another school are never accepted on the basis of the header alone.

PostgreSQL Row-Level Security is deferred. The current connection pool has no transaction-scoped tenant initialization/reset strategy, so enabling RLS now would create unreliable policy state across pooled connections.

## Migrations

Run `cd backend; alembic upgrade head`. To inspect migration state use `alembic current` and `alembic history`. The initial Phase 1 migration has a downgrade that removes only its own tables, indexes, and seeded role data by dropping the role table.
