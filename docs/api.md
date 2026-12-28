# API

Start the server with `uvicorn app.api.app:app --reload`.
Interactive docs are at `/docs`.

## Parse endpoints

```
POST /v1/parse/geojson     JSON body: GeoJSON Polygon/Feature/FeatureCollection
POST /v1/parse/kml         Multipart file upload (.kml)
POST /v1/parse/shapefile   Multipart file upload (.zip containing .shp, .shx, .dbf, .prj)

Response:
{
  "polygon": { ...GeoJSON Polygon... },
  "edges": [ { "index": 0, "length_ft": 82.3 }, ... ],
  "area_sqft": 9840.0,
  "area_acres": 0.226
}
```

The frontend uses the `edges` list to render each edge with its length, letting the user click the road-facing side before submitting.

Uploads are limited to 2 MB, and a parcel to 1,000 points and about 10 km across.
[Decision 4](decisions/0004-limit-request-and-parcel-size.md) explains why.

## Other endpoints

```
POST /v1/feasibility   Find and score splits
POST /v1/split/compute Check a split line you drew
POST /v1/buildings     Find existing buildings on a parcel
POST /v1/parcels/lookup Load the parcel at a point
POST /v1/zoning/lookup Find the zoning of a parcel, and its rules if on file
POST /v1/geocode       Find a US address, roughly
POST /v1/reports       Save a report to share
GET  /v1/reports/{id}  Load a saved report
GET  /health           Health check
```

## Parcel lookup

```
POST /v1/parcels/lookup
{ "lon": -78.6478, "lat": 35.7655 }

Response:
{
  "covered": true,
  "parcel": { ...same fields as the parse endpoints..., "parcel_id": "1703425523", "address": "1118 GREEN ST", "source": "NC OneMap" }
}
```

`covered` is false when no public layer includes the place.
`parcel` is null when there is no parcel at the point, such as in a road.
A layer that fails, or has not answered after 3 seconds, is asked once more, and the first answer is used.
The endpoint returns 503 when neither request works, and 422 when the parcel is unclear.

## Feasibility request

```
POST /v1/feasibility
{
  "geometry": { ...GeoJSON Polygon... },
  "frontage_edge_indices": [0],
  "zoning": {
    "district_code": "R-1-2",
    "min_lot_area_sqft": 6825,
    "min_lot_width_ft": 65,
    "min_lot_depth_ft": 100,
    "setback_front_ft": 25,
    "setback_side_ft": 8,
    "setback_rear_ft": 15,
    "minor_subdivision_threshold": 4,
    "allows_flag_lots": false
  }
}

Response:
{
  "status": "complete",
  "max_theoretical_lots": 2,
  "scenarios": [
    {
      "num_resulting_lots": 2,
      "lot_layout_type": "SIMPLE_HALVE",
      "subdivision_review_tier": "ADMINISTRATIVE_MINOR",
      "risk_flags": [ { "category": "...", "severity": "...", "message": "..." } ],
      "lots": [
        {
          "geometry": { ...GeoJSON Polygon... },
          "buildable_area": { ...GeoJSON geometry inside the setbacks... },
          "area_sqft": 9750, "frontage_ft": 75, "width_ft": 75, "depth_ft": 130,
          "has_direct_frontage": true, "existing_coverage_pct": 0
        }
      ],
      ...
    }
  ],
  "disqualifying_flags": [],
  "flood_zones": [ { "geometry": { ... }, "zone": "AE", "risk": "HIGH", "parcel_pct": 0.16 } ],
  "not_checked": ["WETLANDS", "STEEP_SLOPES", ...],
  "score": { ... },
  "data_gap": false
}
```


## Running the engine directly

```python
from shapely.geometry import Polygon, LineString
from app.engine.calculator import calculate_subdivision_scenarios
from app.engine.types import ParcelGeometryInput, ZoningRulesInput

parcel = ParcelGeometryInput(
    boundary=Polygon([(0,0),(80,0),(80,125),(0,125),(0,0)]),
    frontage_edge=LineString([(0,0),(80,0)]),
    zoning_district_code="R-1-2",
)
zoning = ZoningRulesInput(
    min_lot_area_sqft=6825,
    min_lot_width_ft=65,
    setback_front_ft=25,
    setback_side_ft=8,
    setback_rear_ft=15,
    requires_public_road_frontage=True,
    allows_flag_lots=False,
    minor_subdivision_threshold=4,
)
result = calculate_subdivision_scenarios(parcel, zoning, constraints=[], existing_structures=[])
print(result.max_theoretical_lots)
```

## Reports

```
POST /v1/reports
{ "label": "123 Main St", ...same fields as POST /v1/feasibility... }

Response: { "id": "88cb1ea0-06e7-4b91-a14d-72b52e1a27b8" }

GET /v1/reports/{id}

Response:
{
  "id": "88cb1ea0-06e7-4b91-a14d-72b52e1a27b8",
  "label": "123 Main St",
  "created_at": "2026-12-24T22:10:00Z",
  "request": { ...what was sent... },
  "result": { ...the feasibility response at the time... }
}
```

The server runs the analysis itself, so a result cannot be supplied.
Both endpoints return 503 when no database is connected.
People open a report at `/r/{id}`.
[Decision 6](decisions/0006-store-report-snapshots.md) explains the design.
