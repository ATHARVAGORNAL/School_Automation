# SchoolFlow architecture

SchoolFlow is a modular monorepo. The React/Vite frontend communicates with a versioned FastAPI API. FastAPI owns domain logic and PostgreSQL persistence; Redis is reserved for queues and scheduled work. The WhatsApp/Baileys process will run independently and communicate through authenticated internal APIs or queues.

Local services: frontend `http://localhost:5173`, API and OpenAPI `http://localhost:8000` and `/docs`; PostgreSQL and Redis remain on the internal Compose network.

Authentication uses short-lived JWT access tokens and rotating, hashed refresh tokens. The frontend keeps access tokens in memory and uses an HttpOnly refresh cookie plus a paired CSRF token for session renewal and logout. See [authentication design](authentication.md).

Tenant identity is resolved from the authenticated user's active membership for the selected `X-School-ID`. The requested identifier only selects context; all access is checked server-side. Future school-owned data tables must carry `school_id` and all backend data operations must be scoped through the verified tenant context. PostgreSQL RLS is deferred until safe transaction- and pooled-connection context handling is available.
