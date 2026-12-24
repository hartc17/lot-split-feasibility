---
paths:
  - "app/api/**"
---

# API

- Each resource group gets its own router in `app/api/routes/`.
- Declare a response model on every endpoint. Never accept or return a raw `dict` without a schema.
- Raise `HTTPException` for client errors. Let unexpected exceptions become a visible 500.
- Use plain `def` for routes that block on network, file or DB calls. An `async def` route that blocks freezes the whole server.
- Mount static files last, so `/v1/*` routes are never shadowed.
