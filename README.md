# Lot Split Feasibility

[![CI](https://github.com/hartc17/lot-split-feasibility/actions/workflows/ci.yml/badge.svg)](https://github.com/hartc17/lot-split-feasibility/actions/workflows/ci.yml)

Can this parcel be split into more lots?
Give it a parcel and the zoning rules, and it draws the lots that fit, explains what blocks a split, and lists what it did not check.

**[Open the live demo](https://lot-split-feasibility.fly.dev)** and choose **Try a sample parcel**.

![A parcel in Raleigh, North Carolina split into two lots that keep the existing house](docs/images/result.png)

## Why it is useful

Lot size alone is misleading.
The parcel below has the area for nine lots, but FEMA floodway covers 87% of it, so every split leaves a lot with no room to build.

![A parcel where a FEMA floodway rules out every split](docs/images/floodway.png)

Every parcel you check stays in one table, with what is left to do or how it came out.

![A table of three sites, two completed with scores and one in progress](docs/images/sites.png)

It is a first look, not legal advice or a survey.
It does not estimate cost, value or profit.

## What it does

- Reads GeoJSON, KML or a zipped shapefile, or a lot you draw on the satellite photo
- Finds a lot by address, with OpenStreetMap and the US Census ([decision 7](docs/decisions/0007-census-geocoder-fallback.md))
- Loads the real parcel outline by address or by a click on the map, anywhere in North Carolina ([decision 8](docs/decisions/0008-public-parcel-layers.md))
- Fills in Raleigh's lot rules for the parcel's zoning district, with a link to the code, and warns when an overlay or condition changes them ([decision 14](docs/decisions/0014-fill-in-zoning-rules-only-when-sure.md))
- Tries side-by-side and flag-lot layouts against minimum lot size, width, depth, setbacks and homes per acre ([decision 15](docs/decisions/0015-measure-depth-straight-back-from-the-road.md))
- Keeps new lot lines clear of existing buildings, from Microsoft's building footprints and OpenStreetMap
- Measures FEMA flood zones on each lot, using data stored in PostGIS
- Checks a split line you draw yourself against the same rules
- Keeps a table of your sites with their progress and results, saved in your browser, with CSV export ([decision 9](docs/decisions/0009-keep-sites-in-the-browser.md))
- Saves a result as a link that keeps showing the original answer
- Scores the result from 0 to 100 and lists common deal-breakers it did not check, such as wetlands and sewer service

Outside Raleigh you type the zoning rules in, so nothing is tied to one county.
The live demo has flood zones for Hays County, Texas and Wake County, North Carolina, and reports them as not checked elsewhere.

## How it is built

| Layer | Technology |
|---|---|
| Geometry | Python 3.12, Shapely 2, pyproj |
| API | FastAPI, Pydantic |
| Spatial data | PostgreSQL 16, PostGIS 3.4, SQLAlchemy, Alembic |
| File parsing | fiona (shapefile), fastkml (KML) |
| Frontend | React 18, MUI, OpenLayers |
| Hosting and CI | Docker, Fly.io, Neon, GitHub Actions |

**It was checked against answers written down first.**
For 18 real parcels in Texas and North Carolina, the expected result was worked out and committed before the app ran.
It matched on 17, and the [validation log](docs/validation.md) explains the miss.
On one parcel, imagery shows a second house now stands [where the app suggested the new lot](docs/validation.md#checked-against-aerial-imagery), although its building data still shows only the first.

**Results do not depend on which way a parcel faces.**
The engine rotates each parcel so the road runs along one axis, finds the splits there, then rotates the lots back.
Tests run the same parcel at different angles and compare the results.

**Measurements hold across the US.**
Each parcel is measured in a map projection centered on it.
Tests check that a lot platted at exactly 100 by 120 ft measures that in five places across the US.

**Flood zones come from PostGIS, not a live FEMA call.**
FEMA's service often drops connections, and stored data keeps a lookup well under a second.
Large zones are cut into small pieces so the spatial index can skip most of them ([decision 3](docs/decisions/0003-store-flood-zones-in-postgis.md)).

**It says what it did not check.**
A parcel only counts as having no buildings when both building sources agree, and missing data is shown as a warning.
Both sources can still miss a newer building, so every suggested split asks the user to look at the satellite map.
Unclear uploads are refused with a message saying what to fix ([decision 1](docs/decisions/0001-reject-unclear-parcel-geometry.md)).

**The engine is pure.**
The split calculation takes plain data in and returns plain data out.
A test fails the build if it imports anything that reaches a database, network or file.

More detail: [architecture diagrams](docs/architecture.md), [API reference](docs/api.md) and [decision notes](docs/decisions/).

---

## Local setup

**Prerequisites:** Python 3.12+, Node 20.19+

```bash
git clone https://github.com/hartc17/lot-split-feasibility
cd lot-split-feasibility
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -e ".[dev]"
pre-commit install

pytest                           # no database or network needed
uvicorn app.api.app:app --reload # open http://localhost:8000
```

Choose **Try a sample parcel** in the app to load a real parcel with its road edge and zoning rules filled in.

**With Docker** instead of Python:

```bash
docker build -t lot-split .
docker run -p 8000:8000 lot-split
```

The image installs the exact versions in `uv.lock`. After changing a dependency, run `uv lock`.

**Frontend dev** (hot reload, proxies `/v1` to `:8000`):

```bash
cd frontend && npm install && npm run dev
# Open http://localhost:5173
```

**Build frontend for production** (output goes to `app/static/`):

```bash
cd frontend && npm run build
```

**Flood zones, parcel and zoning lookup, and report links** need a database.
Without one the app still runs, lists flood zones as not checked, asks the user to draw the lot and type in the rules, and cannot create links.
Copy `.env.example` to `.env`, then:

```bash
docker compose up -d
alembic upgrade head
python scripts/load_flood_zones.py    # Hays County, Texas; about 3 minutes
```

Use `--dfirm` to load another county by its FEMA map ID, such as `37183C` for Wake County, North Carolina, where the sample parcel is.

**Spatial SQL tests** run against a throwaway database on the same server:

```bash
pytest -m postgis tests/postgis
```

---

## Deployment

The demo runs on Fly.io with a Neon database, set up in `fly.toml`.
[Decision 5](docs/decisions/0005-host-on-fly-and-neon.md) explains the choice.

```bash
fly deploy --local-only --ha=false
```

Migrations run before each new version starts.
A new database needs `CREATE EXTENSION postgis`, then `fly secrets set DATABASE_URL=...` and the flood zone loader.

---

## Project structure

```
app/
  engine/       Pure split calculation: no database, network or file access
  scoring/      Rule-based 0-100 score and verdict
  parsers/      GeoJSON, KML and shapefile readers, and projection to feet
  adapters/     Outside data: FEMA flood zones, building footprints, parcel outlines and address search
  api/          FastAPI app, request and response schemas, one router per resource
  models/       SQLAlchemy models (PostgreSQL + PostGIS)
  static/       Built frontend, generated by `npm run build`
frontend/       React + MUI + OpenLayers source
migrations/     Alembic migrations
tests/          Mirrors app/, plus shared fixtures
data/           Real Texas and North Carolina parcels used by the tests
scripts/        Command-line helpers, including the flood zone loader
docs/           Architecture diagrams, decision notes, original spec and phase plans
```

---

## Status

Phase numbers match the [original spec](docs/superpowers/plans/lot-split-feasibility-spec.md).

| Phase | Status | Description |
|---|---|---|
| 0 | Done | Zoning research for Kyle, Texas |
| 1 | Done | Split engine and database models |
| 2 | Done | ArcGIS parcel client and migrations |
| 3 | Done | File parsers, projection and API |
| 4 | Done | Shareable report links |
| 6 | Done | Web UI |
| 7 | Done | Scoring and verdict |
| 9 | Done | Multi-parcel workspace |
| 10 | Done | [Validation log](docs/validation.md): expected answers for 18 real parcels, failures included |
| 11 | Done | Building footprints |
| 12 | Done | FEMA flood zones, stored and queried in PostGIS |
| 13 | Done | [Live demo](https://lot-split-feasibility.fly.dev) on Fly.io and Neon |
| 14 | Done | Parcel lookup by address or map click, for North Carolina |
| 15 | Raleigh done | [Zoning lookup](docs/superpowers/plans/2026-12-24-phase15-zoning-data.md): find a parcel's district and overlays, and fill in its rules. Other Wake County towns are next |
| 16 | Done | Sites page: every parcel, its progress and its result in one table |
| 17 | Done | Redesign, with the map drawn like a recorded plat ([decision 10](docs/decisions/0010-draw-the-map-like-a-plat.md)) |
| 18 | Done | Look suited to real estate finance ([decision 11](docs/decisions/0011-look-like-an-investment-firm.md)) |
| 19 | Done | Side panel usability: named sides and answers that update ([decision 12](docs/decisions/0012-sides-not-edges-and-live-answers.md)) |
| 20 | Done | Results that follow an analyst's questions ([decision 13](docs/decisions/0013-results-answer-the-analysts-questions.md)) |
| 21 | Done | Every way to add a lot in the side panel, which stays open while drawing |
| 5 | Not planned | PDF reports |
| 8 | Not planned | Sales comparisons and valuation |
