# WhatsApp service

The isolated Baileys service is planned for Phase 3. Keep its runtime and credentials separate from FastAPI. Authentication state belongs in ignored private `auth_info/` storage and must never be committed.
