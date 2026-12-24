---
paths:
  - "migrations/**"
  - "app/models/**"
---

# Models and migrations

- Every model change needs a migration in the same PR.
- Never edit a migration that is already on `main`. Add a new one. A hook blocks this.
- Import every model in `app/models/__init__.py` and `migrations/env.py`, or Alembic will not see it.
- Check each migration in both directions: `alembic upgrade head`, `alembic downgrade -1`, `alembic upgrade head`.
