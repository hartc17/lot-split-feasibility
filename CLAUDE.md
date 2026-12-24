# Lot Split Feasibility

Screens whether a parcel could be split under zoning rules the user enters.
FastAPI + Shapely backend, React/MUI/OpenLayers frontend, PostGIS for stored data.
Data flow is in `docs/architecture.md`. Phase status lives only in `README.md`.

## Commands

- Python: `.venv/Scripts/python.exe` (Windows), `.venv/bin/python` (Mac/Linux)
- Test: `python -m pytest`
- Test spatial SQL, with Docker running: `docker compose up -d`, then `python -m pytest -m postgis tests/postgis`
- Lint everything, as CI does: `python -m pre_commit run --all-files`
- Frontend, from `frontend/`: `npm run dev`, `npm test`, `npm run lint`, `npm run build`

## Hard boundaries

- `app/engine/` is pure: no DB, ORM, network or file I/O. An AST test enforces it.
- The engine works in feet. Project in `app/engine/inputs.py`, never inside the engine.
- Split strategies only work in the road-aligned frame (`app/engine/frame.py`).
- Never hand-edit `app/static/`. Run `npm run build` and commit the result with UI changes.
- Never edit a migration that is already on `main`. Add a new one.
- No per-jurisdiction Python files. Jurisdiction config is a DB row.
- Never report something unchecked as clear. Add it to `not_checked`.
- Every claim in the README must be backed by a test or a documented check.

## Workflow

- Never commit to or force-push `main`. Use a `claude/<slug>` branch, and open a PR with `gh pr create`.
- Merge a PR yourself with `gh pr merge --merge` once every CI check passes, then start the next slice. Never merge with a failing or pending check.
- Ask the user first about anything that costs money, needs an account, deletes data, changes the agreed plan, or puts the app online.
- One logical change per commit, titled `Phase N: short description`, with its docs.
- Run pytest right before committing. Never use `--no-verify`.
- Never add an agent as co-author. Never edit CHANGELOG.md or generated files.
- Bugs: reproduce as a user would, add a failing test, then fix.
- When behavior changes, update `README.md`, `docs/architecture.md`, the spec and the phase plan. Remove stale "pending" or "future" wording.
- Record notable tradeoffs in `docs/decisions/`.

## Code

- Prefer quality, simplicity, robustness and long-term maintainability over development speed.
- Comment only on a non-obvious why. No dead code, and no abstraction before three real cases.
- Type all function signatures (`X | None`, not `Optional[X]`). Use Pydantic models at every API boundary.
- Validate only at system boundaries: user input, external APIs and file uploads.
- Add dependencies to `pyproject.toml` with `>=`, and only when the standard library or an existing one will not do.
- Fix lint errors, test failures, flaky tests and visible UI flaws you come across, even unrelated ones.
- Be picky about the UI. Check changes in a real browser.

## Writing

- No em dashes. Use a plain dash.
- In long Markdown files, put each sentence on its own line.
