# SchoolFlow

SchoolFlow is a self-hostable school communications and daily operations platform. Phase 1 provides school workspaces, accounts, session authentication, tenant membership, role permissions, and the authenticated application shell. Admissions, academic, and fee workflows are future modules.

## Stack

- Frontend: React, TypeScript, Vite, responsive CSS
- Backend: Python, FastAPI, SQLAlchemy, Alembic
- Data and jobs: PostgreSQL and Redis
- Local deployment: Docker Compose
- Planned WhatsApp integration: isolated Node.js, TypeScript, Baileys service

## Prerequisites

Docker Engine with Compose is the simplest path. For development outside containers, install Python 3.12+, Node.js 22+, npm, PostgreSQL 16+, and Redis 7+.

## Start the application

1. Copy `.env.example` to `.env` and set unique local secrets.
2. Run `docker compose up --build`.
3. Open the frontend at `http://localhost:5173`; API docs are at `http://localhost:8000/docs`.

The database and Redis data persist in named Docker volumes. To stop services while preserving data, run `docker compose down`.

## Local development

Backend: `cd backend`, create and activate a virtual environment, install `requirements.txt`, then run `uvicorn app.main:app --reload`. Frontend: `cd frontend`, run `npm install`, then `npm run dev`.

## Authentication and database migrations

Registration creates a school workspace and its initial administrator. Access tokens are short-lived and held in frontend memory. Refresh tokens are rotated and stored only as hashes in PostgreSQL; the browser receives the refresh token in an HttpOnly cookie and a separate CSRF cookie. `AUTH_COOKIE_SECURE=false` is suitable only for local HTTP development; use HTTPS and secure cookies outside development. See [authentication and tenancy](docs/authentication.md).

Alembic is configured in `backend/alembic.ini`; migrations are under `backend/migrations`. The backend Compose container applies migrations before starting FastAPI. For local development outside Compose, run `cd backend; alembic upgrade head` after PostgreSQL is available. The first Phase 1 migration creates accounts, schools, memberships, roles, and token tables and seeds the built-in roles.

## Testing

Run backend checks with `cd backend; python -m pytest`. Run frontend tests and build with `cd frontend; npm test` and `npm run build`. Validate Compose configuration with `docker compose config`.

## Git workflow

Use `develop` for integration and focused `feature/*`, `bugfix/*`, or `hotfix/*` branches for changes. Use conventional commits; see `docs/development-workflow.md`.

## Deployment

The Compose file is intended for local development and self-hosted evaluation. Review `docs/deployment.md` before production deployment; TLS, backups, and production hardening remain follow-on work.
