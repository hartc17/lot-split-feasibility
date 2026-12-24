# Polish, README and shareable reports

Goal: make the live demo and the repo look professional to someone spending two minutes on them, then add report links.

Work through the slices in order.
Each slice is one branch and one PR, merged when all CI checks pass.
Tick boxes in the PR that does the work, so this file always shows where to resume.

## Slice 1: UI polish (`claude/ui-polish`)

**First impression**

- [ ] Header: logo, name, one-line description, link to the GitHub repo
- [ ] Empty state: what the tool does, the three steps, and a prominent "Try a sample parcel" button
- [ ] Start the map on the continental US instead of all of North America
- [ ] Page title and description tags, so shared links look right

**While filling in a parcel**

- [ ] Replace "Edit" with separate sections named for the task: "Road frontage" and "Your own split lines"
- [ ] Hide very short edges behind a "Show short edges" control, and never hide a selected one
- [ ] Only label an edge on the map when it is long enough on screen, selected or hovered
- [ ] Replace "contiguous edges" and similar wording with plain language
- [ ] Zoning fields: full labels, units inside the field, grouped by lot size, setbacks and rules
- [ ] Full-width run button, with a line saying what is missing when it is disabled
- [ ] Section headings readable, without the gap under each one

**Results**

- [ ] Results at the top of the sidebar once they exist, above the form
- [ ] Plain labels instead of "Admin minor" and "Plan. comm."
- [ ] Parcel outline stays visible over flood shading
- [ ] Consistent colors taken from the theme

**Layout**

- [ ] Below 900 px wide, stack the map above the panel
- [ ] Check at 1440x900, 1024x768 and 390x844 in a real browser

## Slice 2: README (`claude/readme-showcase`)

- [ ] Screenshot of a finished result near the top, stored in `docs/images/`
- [ ] Opening that says what it is, what is technically interesting, and links the demo
- [ ] Move the long API reference to `docs/api.md`
- [ ] Follow the setup steps from a fresh clone and fix anything that fails
- [ ] Set the GitHub repo description, website and topics
- [ ] LICENSE: the choice belongs to the repo owner, so ask and do not add one

## Slice 3: Shareable reports (`claude/report-links`)

Design:

- A report is a saved copy of the request and the response.
  Opening a link shows the original answer, even if the engine or flood data has changed since.
- The user chooses to share. Running an analysis does not save anything.
- `POST /v1/reports` takes the same body as `/v1/feasibility`, and the server computes the result itself.
  It never stores a result sent by the browser, so a link cannot show a made-up answer.
- `GET /v1/reports/{id}` returns the saved copy, or 404.
- `/r/{id}` serves the same UI, which loads the report read-only.
- Without a database, `POST` returns 503 with a clear message and the rest of the app works as before.
- IDs are random UUIDs. There is no list endpoint.

Tasks:

- [ ] New migration that replaces the unused `reports` columns (never edit `b2a3f91dc017`)
- [ ] Model, adapter functions, router, response models
- [ ] Remove the always-null `report_id` from the feasibility response
- [ ] Limit storage growth: cap the total number of saved reports
- [ ] Share button that copies the link, and a read-only report view with its date
- [ ] Unit tests, and PostGIS tests for save, load and missing IDs
- [ ] `docs/decisions/0006-store-report-snapshots.md`, README, architecture and spec updates

## Resuming

- Local server: `.venv/Scripts/python.exe -m uvicorn app.api.app:app --port 8011`
- After UI changes: `npm run build` in `frontend/`, and commit `app/static/`
- Merging does not deploy. After a visible change is merged, run `flyctl deploy --local-only --ha=false --yes` from `main`, then open the live site and run the sample.
