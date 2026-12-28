# Architecture

## System Overview

```mermaid
flowchart TB
    subgraph Input["Input Layer — user provides geometry + rules"]
        UPLOAD["File Upload\n(GeoJSON / KML / Shapefile zip)"]
        DRAW["Draw on Map\n(address search + satellite photo,\nReact + OpenLayers, frontend/)"]
        APN["Address or map click"]
        FORM["Zoning Rules Form\n(min lot size, setbacks, etc.)"]
    end

    subgraph Parsers["app/parsers/"]
        PGJ["geojson.py"]
        PKML["kml.py"]
        PSHP["shapefile.py"]
        PROJ["projection.py\nWGS84 → local feet\n(centered on the parcel)"]

        PGJ --> PROJ
        PKML --> PROJ
        PSHP --> PROJ
    end

    subgraph API["app/api/"]
        PARSE["/v1/parse/*\nReturns polygon + labeled edges\n(user picks road side)"]
        FEAS["/v1/feasibility POST\nRuns engine, returns result"]
        BLDG["/v1/buildings POST\nFetches footprints for a parcel"]
        REP["/v1/reports\nSaves and loads shared reports"]
        HEALTH["/health"]
    end

    subgraph EngineInputs["app/engine/inputs.py"]
        BPG["build_parcel_geometry_input()\nprojects polygon, extracts frontage edge"]
        BZR["build_zoning_rules_input()\nvalidates user-entered fields"]
    end

    subgraph Engine["app/engine/  — pure functions, zero I/O"]
        T["types.py\nParcelGeometryInput\nZoningRulesInput\nConstraintInput"]
        G["geometry.py"]
        EL["eligibility.py"]
        STRAT["strategies/\nsimple_halve, frontage_strip, flag_lot"]
        CN["constraints.py"]
        CA["calculator.py\ncalculate_subdivision_scenarios()"]

        T --> G
        T --> EL
        T --> STRAT
        T --> CN
        EL --> CA
        STRAT --> CA
        CN --> CA
        G --> EL
        G --> STRAT
    end

    subgraph Buildings["app/adapters/buildings.py"]
        MSBF["Microsoft Global ML\nBuilding Footprints\n(quadkey tiles, no auth)"]
        OVER["OSM Overpass\n(second source)"]
        MSBF -->|"fails or finds nothing"| OVER
    end

    subgraph AddressSearch["Address search"]
        NOMINATIM["OSM Nominatim\n(called by the browser)"]
        CENSUS["US Census geocoder\n(app/adapters/geocoder.py, approximate)"]
        NOMINATIM -->|"house number not found"| CENSUS
    end

    subgraph ParcelLookup["Parcel lookup (app/adapters/parcel_lookup.py)"]
        ARC["ArcGISParcelAdapter\nany ArcGIS parcel layer"]
    end

    subgraph ZoningLookup["Zoning lookup (app/adapters/zoning.py)"]
        ZMAP["District layer and overlay layers\nof the city's ArcGIS map"]
    end

    subgraph DB["PostgreSQL + PostGIS"]
        REPORTS["reports\nrequest, result (JSONB)"]
        SOURCES["parcel_sources\nlayer_url, field_map, coverage"]
        SOURCES -->|"layer that covers the point"| ARC
        ZSOURCES["zoning_sources\nlayers, overlays, coverage"]
        ZRULES["zoning_districts\nrules, section, link, date checked"]
        ZSOURCES -->|"map that covers the parcel"| ZMAP
    end

    UPLOAD --> Parsers
    DRAW --> FEAS
    APN --> ParcelLookup
    ARC --> FEAS
    PARSE --> ZoningLookup
    ZMAP -->|"district code"| ZRULES
    ZRULES -->|"fills in"| FORM

    Parsers --> PARSE
    PARSE --> FEAS
    PARSE --> BLDG
    BLDG --> Buildings
    Buildings --> FEAS
    FORM --> FEAS

    FEAS --> BPG
    FEAS --> BZR
    BPG --> CA
    BZR --> CA

    CA --> FEAS
    FEAS --> REP
    REP --> REPORTS
```

## Input → Parse → Pick Road Side → Run Flow

```mermaid
sequenceDiagram
    participant User
    participant Frontend as Frontend (React + OL)
    participant API
    participant Parsers
    participant Engine

    User->>Frontend: Upload GeoJSON / KML / SHP
    Frontend->>API: POST /v1/parse/{format}
    API->>Parsers: parse → project to feet
    Parsers-->>API: polygon + edges [{index, length_ft}]
    API-->>Frontend: ParseResponse

    Frontend->>User: Show parcel on map, edges grouped into named sides
    User->>Frontend: Pick the side that faces the road
    Frontend->>API: POST /v1/zoning/lookup {polygon}
    API-->>Frontend: Districts, overlays, and rules with their source where on file
    User->>Frontend: Check or fill in the zoning rules form

    Frontend->>API: POST /v1/feasibility {geometry, frontage_edge_indices, zoning, zoning_context}
    API->>Engine: build_parcel_geometry_input() + calculate_subdivision_scenarios()
    Engine-->>API: SubdivisionFeasibilityResult
    API-->>Frontend: FeasibilityResponse {scenarios with lot shapes, flags, not_checked, score}
    Frontend->>User: Draw the selected scenario's lots and buildable areas on the map
```

`zoning_context` is what the zoning map said, as codes and names only.
The server turns it into rules, links and warnings again for each result (`app/api/zoning.py`), and [decision 14](decisions/0014-fill-in-zoning-rules-only-when-sure.md) explains when rules are filled in.

The browser groups edges into sides (`frontend/src/sides.js`) and sends every edge of the picked sides as `frontage_edge_indices`.
After the first check, a change to the shape, road side or rules runs the check again by itself ([decision 12](decisions/0012-sides-not-edges-and-live-answers.md)).

## Where a user's work is kept

The browser keeps the user's sites in local storage, one record each (`frontend/src/siteStorage.js`), and shares them between tabs.
The server only stores a site when the user creates a report link.
[Decision 9](decisions/0009-keep-sites-in-the-browser.md) explains why.

## Engine Data Flow

```mermaid
flowchart LR
    IN["ParcelGeometryInput\n(boundary in feet, frontage_edge, other_roads)\nZoningRulesInput\nConstraintInput[]\nStructureInput[]"]

    IN --> EL["check_eligibility()"]
    EL -->|"DATA_GAP or\nMULTI_DISTRICT"| EARLY1["return early\ndata_gap=True"]
    EL -->|"area shortfall or\ntoo few homes per acre"| EARLY2["return early\nno scenarios"]
    EL -->|pass| FRAME["FrontageFrame\nrotate so road = +x, depth = +y"]
    FRAME --> STRAT

    subgraph STRAT["Strategy Layer"]
        FS["run_frontage_strip()\n2 lots (equal, else nearest valid)\nkeeps full setback to buildings if possible\nleaves each lot room outside a floodway\n3–6 equal-width strips,\nup to the density limit"]
        FLG["run_flag_lot()\nif allows_flag_lots\nstrip on either side"]
    end

    STRAT -->|"only possible\nif vacant"| CONFLICT["EXISTING_STRUCTURE_CONFLICT\nno scenarios"]
    STRAT -->|"only possible\nwith shallower lots"| DEPTH["ZONING_DEPTH_SHORTFALL\nno scenarios"]
    STRAT -->|"only possible\nwithout a floodway"| BLOCKED["FLOOD_ZONE_EXPOSURE\nno scenarios"]
    STRAT --> AC["flag_constraints()\nsay which lots each\nconstraint touches"]
    AC --> BACK["restore lots to\nmap coordinates"]
    BACK --> RANK["_rank_scenarios()\nvariance → rezone → flag lot\n→ risk flags → num lots"]
    RANK --> OUT["SubdivisionFeasibilityResult\nmax_theoretical_lots\nscenarios[]\ndisqualifying_flags[]"]
```

The strategies only accept geometry in the frontage frame (`app/engine/frame.py`).
They treat x as distance along the road, which has no meaning in map coordinates.

No automatic split line may cross an existing structure or break its setback, which depends on whether the line is behind it, in front of it or beside it.
When that rules out every option on a parcel that could be split if vacant, the result is `EXISTING_STRUCTURE_CONFLICT`.

Each lot line gets the setback for the way it faces: front along the road, rear facing away from it, side otherwise.
[Decision 15](decisions/0015-measure-depth-straight-back-from-the-road.md) explains how depth is measured between those lines.
On a parcel with several roads, this runs once for each road and the one that fits the most lots is kept.
[Decision 16](decisions/0016-measure-each-lot-on-one-road.md) explains how marked sides become roads.

A lot needs one contiguous area of at least 400 sqft inside those setbacks, unless it already holds a house-sized structure.

## Building Lookup

`fetch_footprints()` resolves Microsoft tile addresses through the published dataset index, because the tile URLs change with every release.
A tile holds hundreds of thousands of buildings, so only those whose first vertex is near the parcel are parsed.
The tile is kept in a temporary file, so later parcels in the same area skip the download.
Only the position of each building stays in memory, because a dense city's tile can be larger than a small server's memory.

Microsoft misses recent construction and OSM misses unmapped areas.
A parcel therefore only counts as having no buildings when both sources agree.
Otherwise the response sets `data_gap`.
Both can still miss the same building, so every suggested split tells the user to check the satellite map.

## Flood Zone Lookup

```mermaid
flowchart LR
    FEMA["FEMA National Flood\nHazard Layer"] -->|"scripts/load_flood_zones.py\none county at a time"| CUT["make_valid (Shapely)\nST_Subdivide (256 points)\nstop if any area is lost"]
    CUT --> TABLE[("flood_zones\nGiST index")]
    PARCEL["Parcel (WGS84)"] --> SQL["find_flood_zones()\nST_Intersection + ST_Union"]
    TABLE --> SQL
    SQL -->|"zones around the parcel"| MAP["Map shading"]
    SQL -->|"floodway = BLOCKING\nhigh risk = SIGNIFICANT\nmoderate = MINOR"| ENGINE["Engine constraints\noverlap per lot"]
    SQL -->|"parcel not fully mapped,\nor no database"| NC["not_checked:\nFLOOD_ZONES"]
```

FEMA maps low-risk land as well as flood zones, so a gap means missing data and not safety.
A parcel only counts as checked when zones with a known risk cover all of it.

## Shared Reports

A shared link opens a saved copy of the request and the response, so it keeps showing the original answer.
The server runs the analysis itself when a link is made, and never stores a result sent by the browser.
The `/r/{id}` page is the same frontend, which loads the report and shows it read-only.
See [decision 6](decisions/0006-store-report-snapshots.md).

## Projection Pipeline

```mermaid
flowchart LR
    RAW["Uploaded geometry\nWGS84, or any CRS with a .prj\nPolygon Z or 2D"]

    RAW -->|"parse_geojson / parse_kml\n/ parse_shapefile_zip\n+ single_parcel() check"| POLY["Shapely Polygon\n(2D, WGS84)"]
    POLY -->|"local_crs(polygon)\nTransformer.from_crs()"| LOCAL["Polygon\n(meters around the\nparcel's center)"]
    LOCAL -->|"× 3.28084"| FEET["Polygon\n(US survey feet)\nready for engine"]
    FEET -->|"extract_roads(indices)"| EDGE["LineStrings\nfrontage_edge, other_roads\n(feet)"]
```

## Database Schema

```mermaid
erDiagram
    reports {
        uuid id PK
        string label
        jsonb request
        jsonb result
        timestamp created_at
    }

    jurisdictions {
        uuid id PK
        string name
        string state
        enum jurisdiction_type
        string fips_code
        int minor_subdivision_threshold
        text gis_feature_server_url
        jsonb gis_field_map
        jsonb gis_zoning_code_map
    }

    parcel_sources {
        int id PK
        string name
        text layer_url
        jsonb field_map
        text terms_url
        geometry coverage
    }

    zoning_sources {
        int id PK
        uuid jurisdiction_id FK
        text districts_url
        jsonb field_map
        text overlays_url
        text overlay_name_field
        jsonb overlays
        text terms_url
        geometry coverage
    }

    zoning_districts {
        uuid id PK
        uuid jurisdiction_id FK
        string code
        int min_lot_area_sqft
        int min_lot_width_ft
        int setback_front_ft
        int setback_side_ft
        int setback_rear_ft
        bool allows_flag_lots
        string source_ordinance_section
        text source_url
        date last_verified_date
    }

    parcels {
        uuid id PK
        uuid jurisdiction_id FK
        uuid zoning_district_id FK
        string apn
        geometry geometry
        float area_sqft
        string zoning_code_raw
        timestamp data_fetched_at
    }

    jurisdictions ||--o{ zoning_districts : "has"
    jurisdictions ||--o| zoning_sources : "publishes"
    jurisdictions ||--o{ parcels : "contains"
    zoning_districts ||--o{ parcels : "governs"
```

> **Note:** The app uses `reports`, `flood_zones`, `parcel_sources`, `zoning_sources`, `zoning_districts` and `jurisdictions`, and runs without any of them. The `parcels` table belongs to the original design and is used by scripts only.

## Engine Isolation Contract

`tests/engine/test_engine_isolation.py` scans every import in `app/engine/` and fails on anything outside a short approved list.
The list holds pure standard library modules, `numpy`, `shapely`, `pyproj`, the engine itself and `app/parsers/projection.py`.
Database, network and file access are therefore all rejected, including modules nobody thought to forbid.

All engine inputs are plain Python dataclasses (`app/engine/types.py`). The calling layer (`app/engine/inputs.py` → `app/api/routes/feasibility.py`) is responsible for parsing uploaded geometry, projecting to feet, selecting the frontage edge, and constructing the input structs before calling `calculate_subdivision_scenarios()`.

## Two Input Paths

```mermaid
flowchart LR
    subgraph Primary["Primary path (any jurisdiction, no DB)"]
        UP["Upload / Draw"] --> PARSE["app/parsers/\n→ Shapely Polygon"] --> PROJ2["projection.py\n→ feet"] --> INP["inputs.py\n→ ParcelGeometryInput"]
        FORM2["Zoning form"] --> ZR["inputs.py\n→ ZoningRulesInput"]
    end

    subgraph Optional["Parcel lookup (areas in parcel_sources)"]
        APN2["Address / map click"] --> ARC2["parcel_lookup.py\n→ GeoJSON"] --> PARSE
        DB2["parcel_sources row"] --> ARC2
    end

    INP --> CALC["calculate_subdivision_scenarios()"]
    ZR --> CALC
    CALC --> RESULT["FeasibilityResponse"]
```
