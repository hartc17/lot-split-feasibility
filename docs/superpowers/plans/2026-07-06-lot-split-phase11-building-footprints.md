# Phase 11: Building Footprints

**Status: Complete**

**Goal:** Enrich every parcel analysis with automatically fetched building footprints.
Footprints unlock three checks that are currently blind spots: whether a proposed split line crosses an existing structure, whether existing buildings violate setbacks from new lot lines, and what lot coverage looks like per resulting section.
The engine already declares `existing_structures` as a planned input (spec §6.1) but it has always been empty.
This phase wires it up end-to-end.

---

## Why now

Pilot validation (Phase 10) will expose the most common failure mode for lot-split feasibility in suburban infill: the existing house is positioned such that any split creates a setback violation or physically cuts through the structure.
Without footprints the engine silently ignores this.
Running pilot validation without footprints means validating an engine that is blind to its single most important physical constraint.
This phase should complete before Phase 10 begins, even though it is numbered higher.

---

## Data source decision

**Microsoft Global ML Building Footprints** — public, no API key, good US suburban coverage.

Microsoft publishes ML-derived footprints for the entire planet.
The dataset is indexed by quadkey (Bing tile scheme).
Tiles are served as gzip-compressed GeoJSON line-delimited files from a public endpoint, queryable without authentication.
Tile addresses are listed in `dataset-links.csv`, which maps each quadkey to its current URL.
At quadkey zoom 9 each tile covers roughly 80 km × 80 km.
The fetch strategy is: compute all zoom-9 quadkeys covering the parcel's bounding box (typically one tile), fetch each tile, decompress, filter to footprints whose centroid or geometry intersects the parcel polygon, return.

**Why not OSM Overpass?**
OSM building coverage is excellent in dense urban cores and weak in suburban and exurban areas.
The target market for this tool is suburban infill lots.
Microsoft's dataset covers these reliably because it was produced by satellite ML rather than crowd-sourcing.

**Why not county GIS / ArcGIS?**
The ArcGIS adapter (Phase 2) is jurisdiction-specific.
Building footprints from Microsoft require zero per-jurisdiction configuration and work on day one for any US parcel.
County GIS footprints can be added as an optional higher-fidelity override later if accuracy requirements demand it.

**Fallback:** If a tile fetch fails (network error, tile missing for that region), the engine proceeds without footprints and sets `data_gap: true` on the result — the same pattern used for other optional inputs.
The user sees an informational flag, not a crash.

---

## Decisions locked in

| Decision | Choice | Rationale |
|---|---|---|
| Fetch trigger | Immediately after parcel parse, in parallel with edge display | No extra user action needed; footprints are always wanted |
| Endpoint | New `POST /v1/buildings` — separate from parse | Parse stays fast and pure (no external I/O); buildings can show their own loading state |
| Coordinate frame returned | WGS84 GeoJSON polygons | Consistent with every other geometry in the public API; projection to feet happens in `inputs.py` |
| Engine input name | `existing_footprints: list[Polygon]` (Shapely, in feet) | Matches the existing spec §6.1 `existing_structures` intent |
| Split line conflict check | Exact Shapely intersection — `split_line.intersects(footprint)` | No tolerance fudge; if the line touches the footprint boundary it is a conflict |
| Setback violation check | After split, for each resulting lot, check every footprint within that lot against the new interior lot line | Only the new interior lot line is checked — the original parcel boundary setbacks are a pre-existing condition the user already knows about |
| Per-parcel state | Add `footprints: GeoJSON.Polygon[]` and `footprintsLoading: bool` to each parcel entry in `useParcels` | Same pattern as `splitLines` and `splitSections` |
| Map layer | New OL vector layer `footprintLayerRef` rendered below the edge layer | Footprints are context; edges and split lines are interactive — layering order reflects this |
| Conflict highlight | Footprint fill color switches from neutral to red when any split line crosses it | Immediate, unambiguous visual feedback without requiring the user to run the analysis |

---

## Architecture

### New backend endpoint

```
POST /v1/buildings
Body:   { "polygon": GeoJSON Polygon }   // WGS84
Response: {
  "footprints": [GeoJSON Polygon, ...],  // WGS84, clipped to parcel
  "source": "microsoft_global_ml",
  "data_gap": false                      // true if tile fetch failed
}
```

**Handler** (`app/api/routes/buildings.py`):

1. Validate the request polygon via Pydantic (`BuildingsRequest`).
2. Compute the parcel's bounding box.
3. Derive the set of zoom-9 quadkeys covering that bbox (typically one; rarely two if the parcel straddles a tile boundary).
4. For each quadkey, fetch and decompress the tile from Microsoft's public endpoint.
   Cache the decompressed tile and one vertex per building in an in-process LRU cache keyed by quadkey — tiles are large (~5–50 MB each) and a single session will re-request the same tile for every parcel in the same neighborhood.
   If the fetch fails or finds nothing, ask OSM Overpass.
   Set `data_gap = True` unless a building was found or both sources agree there is none.
5. Parse the GeoJSON line-delimited tile, filter to footprints intersecting the parcel polygon (Shapely `intersects`).
6. Clip each footprint to the parcel polygon (`shapely.intersection`) so the returned geometries are entirely within the parcel.
7. Return as a `BuildingsResponse`.

The quadkey utility lives in `app/parsers/quadkey.py` — a pure function with no I/O, unit-testable against known lat/lon → quadkey pairs.
The tile fetch and LRU cache live in `app/adapters/buildings.py`.

### Engine changes (`app/engine/`)

**`app/engine/inputs.py`**

Add `existing_footprints: list[Polygon] = field(default_factory=list)` to `ParcelGeometryInput` (or the equivalent input dataclass).
Project each footprint from WGS84 to the same local-feet CRS as the parcel polygon before passing to the engine.
Assert that footprint geometries are in feet (same assertion boundary as the parcel polygon).

**`app/engine/calculator.py`** — new checks inside `calculate_subdivision_scenarios()`:

*Check A — Split line / footprint intersection* (evaluated per manual split line, if any):
```python
for line in split_lines:
    for footprint in existing_footprints:
        if line.intersects(footprint):
            flags.append(Flag.SPLIT_LINE_CROSSES_STRUCTURE)
```
This flag is `BLOCKING` severity — a split line that bisects a house is not a feasible split regardless of zoning.

*Check B — Setback violation of existing structure from new interior lot line* (evaluated per scenario):
```python
for scenario in candidate_scenarios:
    new_interior_line = compute_interior_lot_line(scenario)
    for footprint in existing_footprints:
        min_dist = footprint.distance(new_interior_line)
        required = zoning_rules.setback_side_ft
        if min_dist < required:
            scenario.flags.append(Flag.EXISTING_STRUCTURE_SETBACK_VIOLATION)
            scenario.flags[-1].detail = {
                "actual_ft": round(min_dist, 1),
                "required_ft": required,
            }
```
Severity: `SIGNIFICANT` — the split is not necessarily impossible (structure could be renovated or a variance sought) but it is a major blocker that must surface prominently.

*Check C — Lot coverage per resulting section* (always evaluated when footprints are present):
```python
for section in scenario.resulting_lots:
    footprints_in_section = [f for f in existing_footprints if section.geometry.contains(f.centroid)]
    coverage_sqft = sum(f.area for f in footprints_in_section)
    section.existing_coverage_sqft = coverage_sqft
    section.existing_coverage_pct = coverage_sqft / section.area_sqft
    if zoning_rules.max_lot_coverage_pct and section.existing_coverage_pct > zoning_rules.max_lot_coverage_pct:
        section.flags.append(Flag.EXISTING_COVERAGE_EXCEEDS_MAXIMUM)
```

**New flags** (add to `app/engine/flags.py`):

| Flag | Severity | Meaning |
|---|---|---|
| `SPLIT_LINE_CROSSES_STRUCTURE` | BLOCKING | A manually drawn split line passes through an existing building footprint |
| `EXISTING_STRUCTURE_SETBACK_VIOLATION` | SIGNIFICANT | After the split, an existing building would be closer to the new interior lot line than the required side setback |
| `EXISTING_COVERAGE_EXCEEDS_MAXIMUM` | SIGNIFICANT | An existing building's footprint already exceeds the zoning district's max lot coverage percentage on one of the resulting lots |
| `NO_FOOTPRINT_DATA` | INFORMATIONAL | Building footprint fetch failed or returned no results — engine proceeded without this check |

**New per-section output fields**:

```python
@dataclass
class ResultingLot:
    ...
    existing_coverage_sqft: float = 0.0
    existing_coverage_pct: float = 0.0
```

### Scoring changes (`app/scoring/scoring.py`)

The **physical buildability** sub-score (currently 25% weight) is updated:

- `SPLIT_LINE_CROSSES_STRUCTURE` (BLOCKING): score → 0, overrides all other physical checks.
- `EXISTING_STRUCTURE_SETBACK_VIOLATION` (SIGNIFICANT): deduct 25–40 points from sub-score depending on how far below the required setback the actual distance falls.
- `EXISTING_COVERAGE_EXCEEDS_MAXIMUM` (SIGNIFICANT): deduct 15 points.
- `NO_FOOTPRINT_DATA` (INFORMATIONAL): deduct 5 points from the sub-score to reflect reduced confidence, not a physical constraint.

### API changes (`app/api/schemas.py`)

`FeasibilityRequest` gains an optional field:
```python
existing_footprints: list[dict] | None = None  # GeoJSON Polygon list, WGS84
```

`FeasibilityResponse.scenarios[*].resulting_lots[*]` gains:
```python
existing_coverage_sqft: float
existing_coverage_pct: float
```

### Frontend changes

**State** (`frontend/src/hooks/useParcels.js`):
```js
// New fields per parcel entry
footprints: [],          // GeoJSON Polygon[]
footprintsLoading: false,
footprintsDataGap: false,
```

**Fetch trigger** (`frontend/src/App.jsx`):
After a parcel is successfully parsed and added, immediately call `POST /v1/buildings` with that parcel's `polygon4326`.
On success, call `update(parcelId, { footprints: data.footprints, footprintsLoading: false, footprintsDataGap: data.data_gap })`.
On error, set `footprintsDataGap: true`.
Pass `footprints` down to `MapView` and include them in the `runFeasibility` call body.

**New API function** (`frontend/src/api.js`):
```js
export async function fetchBuildings(polygon4326) {
  const res = await fetch('/v1/buildings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ polygon: polygon4326 }),
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}
```

**Map layer** (`frontend/src/hooks/useMapLayers.js`):
Add `footprintLayerRef` — a `VectorLayer` with a style that fills footprints with a semi-transparent warm gray and a 1px darker border.
When a split line intersects a footprint, that footprint's feature gets `conflict: true` set and the style switches to a semi-transparent red fill.
The conflict check runs client-side as split lines are added, using the OL geometry intersection API — this gives immediate visual feedback without waiting for the feasibility run.

**Layer visibility control** (`MapControls.jsx`):
Add "Buildings" to the `LAYER_LABELS` map so users can toggle the footprint layer on/off from the Layers popout.

**Sidebar additions**:

*Edit section — SplitPanel*: When a split line is drawn and footprint data is available, show a small warning banner inside `SplitPanel` if `SPLIT_LINE_CROSSES_STRUCTURE` would be triggered:
```
⚠ This split line crosses an existing structure.
```
This check can be evaluated client-side immediately — no round-trip needed.

*Results section — ResultsPanel*: For each resulting lot in the scenarios table, show `existing_coverage_pct` as a new stat row.
If the lot has `EXISTING_STRUCTURE_SETBACK_VIOLATION`, show an inline `StatusChip label="Setback issue" color="red"` next to that lot.

---

## Scope

### Task 1 — Quadkey utility (`app/parsers/quadkey.py`)

Pure functions with no I/O:
- `lat_lon_to_quadkey(lat, lon, zoom) -> str`
- `bbox_to_quadkeys(min_lon, min_lat, max_lon, max_lat, zoom) -> list[str]`
- `quadkey_to_tile_bbox(quadkey) -> tuple[float, float, float, float]`

Tests in `tests/parsers/test_quadkey.py`.
Use known reference values (e.g. the quadkey for Austin, TX at zoom 9 is a known quantity) as fixtures.

### Task 2 — Buildings adapter (`app/adapters/buildings.py`)

- `fetch_footprints(polygon_wgs84: Polygon) -> tuple[list[Polygon], bool]`
  Returns `(footprints, data_gap)`.
  Uses `bbox_to_quadkeys` from Task 1, fetches tiles, clips to polygon, returns WGS84 footprint polygons.
- In-process LRU cache via `functools.lru_cache` on the tile-fetch inner function.
  The cache key is the quadkey string.
  Cache size: 16 tiles — large enough for a multi-parcel session in one neighborhood.

Tests in `tests/adapters/test_buildings.py`:
- Mock the HTTP fetch; verify filtering and clipping logic with synthetic tile data.
- Test the data-gap path (mock fetch raises `httpx.TimeoutException`).

### Task 3 — New API endpoint (`app/api/routes/buildings.py`)

```python
@router.post("/buildings", response_model=BuildingsResponse)
async def get_buildings(request: BuildingsRequest):
    ...
```

Register in `app/api/app.py` before the `StaticFiles` mount.
Tests in `tests/api/test_buildings.py` — mock the adapter, test request validation and response shape.

### Task 4 — Engine integration

Add `existing_footprints` to engine inputs.
Implement checks A, B, C in `calculator.py`.
Add new flags to `flags.py` and `snakeToTitle` mapping in `frontend/src/config.js`.
Tests in `tests/engine/test_building_checks.py`:
- Split line that clearly crosses a footprint → `SPLIT_LINE_CROSSES_STRUCTURE`.
- Split line that does not cross any footprint → no flag.
- Resulting lot where existing structure is 3 ft from new lot line with 5 ft required side setback → `EXISTING_STRUCTURE_SETBACK_VIOLATION` with `actual_ft: 3.0`.
- Resulting lot where existing structure is 6 ft from new lot line with 5 ft required → no flag.
- Footprint area / lot area > `max_lot_coverage_pct` → `EXISTING_COVERAGE_EXCEEDS_MAXIMUM`.
- `existing_footprints = []` → no flags, engine runs as before.

All tests use synthetic Shapely geometries in feet — no network, no DB.

### Task 5 — Scoring update

Update `score_physical_buildability()` in `app/scoring/scoring.py`.
Update scoring tests in `tests/scoring/` to cover the new flag deductions.

### Task 6 — Frontend: state, fetch, map layer

- Add `footprints`, `footprintsLoading`, `footprintsDataGap` to `useParcels`.
- Add `fetchBuildings` to `api.js`.
- Wire fetch in `App.jsx` (`handleUploadFiles` and `handleDrawComplete` both call it after parse).
- Add `footprintLayerRef` to `useMapLayers` with conflict-detection style logic.
- Pass footprints to `MapView` and include in the feasibility request body.
- Add "Buildings" to `LAYER_LABELS` in `MapControls.jsx`.

### Task 7 — Frontend: sidebar and results display

- `SplitPanel`: add conflict warning when `splitLines` intersect any footprint (evaluate client-side with OL geometry).
- `ResultsPanel`: add `existing_coverage_pct` stat row and `EXISTING_STRUCTURE_SETBACK_VIOLATION` chip per resulting lot.
- Add new flag keys to `SUBSCORE_LABELS` / display strings in `frontend/src/config.js`.

### Task 8 — Build, tests, PR

- `pytest` — all existing 194 tests plus new ones for Tasks 1–5.
- `npm run build` — verify no new ESLint errors.
- Branch `claude/phase11-building-footprints`, PR for review.

---

## Out of scope for this phase

- County GIS building footprints as a higher-fidelity alternative source.
- Floor count, building height, year built — present in the Microsoft dataset but not needed by the engine.
- Overlap detection between a footprint and a proposed new structure (that is a future design-review tool, not a feasibility-screening tool).
- Caching fetched footprints to Postgres — the in-process LRU cache is sufficient for session-level reuse.
  DB caching is a Phase 4 concern once Postgres is active.

---

## Open questions

1. **Tile zoom level** — zoom 9 keeps tile count per parcel at 1 but tiles are large (potentially 10–50 MB compressed depending on urban density).
   Zoom 12 tiles are smaller but more tiles may be needed per parcel.
   The right zoom level should be chosen empirically during Task 2 implementation by benchmarking tile sizes for target suburban areas.
   The `bbox_to_quadkeys` utility abstracts this so the zoom can be changed without touching the adapter logic.

2. **Microsoft tile URL scheme (resolved)** — the exact URL pattern for the public Azure Blob Storage tiles should be confirmed against the Microsoft GlobalMLBuildingFootprints GitHub repo during Task 2 implementation, as Microsoft has revised the hosting scheme at least once.
   If the public tile scheme is unavailable or too slow, the fallback is OSM Overpass with a `building=*` filter, which is less reliable in suburban areas but requires no data download infrastructure.
   Resolved: the fixed blob URL stopped allowing public access, so tile URLs now come from the dataset index.

3. **Footprint accuracy** — Microsoft's ML-derived footprints are good but not survey-grade.
   A footprint boundary may be off by 1–3 feet.
   The setback check in Check B should apply a small tolerance (e.g. flag as `EXISTING_STRUCTURE_SETBACK_VIOLATION` only when `actual_ft < required_ft - 1.0`) to avoid false positives from footprint imprecision.
   This tolerance is a named constant in the engine, not a magic number.
