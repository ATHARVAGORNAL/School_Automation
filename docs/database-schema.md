# Database schema

PostgreSQL is the system of record. SQLAlchemy 2.x models and Alembic migrations live in `backend/app/models` and `backend/migrations`. Phase 0 establishes connection and migration tooling; domain tables and tenant policies are introduced with Phase 1 and later modules. Every school-owned record must carry a server-enforced `school_id`.
