# Deployment

## Local Docker deployment

1. Copy `.env.example` to `.env` and replace placeholder secrets.
2. Run `docker compose up --build`.
3. Open `http://localhost:5173` for the frontend and `http://localhost:8000/docs` for API docs.
4. Stop with `docker compose down`; named volumes retain Postgres and Redis data. Use `docker compose down -v` only when intentionally deleting local data.

Backups, TLS termination, production secrets, and hardened deployment settings are part of production readiness.
