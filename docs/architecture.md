# SchoolFlow architecture

SchoolFlow is a modular monorepo. The React/Vite frontend communicates with a versioned FastAPI API. FastAPI owns domain logic and PostgreSQL persistence; Redis is reserved for queues and scheduled work. The WhatsApp/Baileys process will run independently and communicate through authenticated internal APIs or queues.

Local services: frontend `http://localhost:5173`, API and OpenAPI `http://localhost:8000` and `/docs`; PostgreSQL and Redis remain on the internal Compose network.

Tenant identity will be resolved from authenticated server-side membership in Phase 1. Client-provided school identifiers must never be trusted for authorization.
