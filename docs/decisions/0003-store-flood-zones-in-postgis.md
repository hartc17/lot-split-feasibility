# 3. Store FEMA flood zones in PostGIS

**Date:** 2026-12-24

## Context

FEMA serves flood zones through a free web service that could be queried for each parcel.
While building this, it often dropped connections, and it failed outright on large responses.
One area in Hays County is about 23 MB by itself.

## Decision

A script loads one county at a time into PostGIS, and the app queries only the database.
The load runs in one transaction and stops if FEMA returns fewer areas than it says exist.
Areas are cut into pieces of at most 256 points with `ST_Subdivide`, so the spatial index can skip most of a large zone.

A floodway is removed from each lot's buildable area.
High-risk zones only add a warning, because building there is allowed with a permit.

## Checks

- Hays County loaded as 2,793 areas covering 679.4 square miles. The county is about 680.
- For four real parcels, the stored shares matched a live FEMA query to within 0.01 percentage points.

## Tradeoffs

- Data goes out of date until the script is run again. `loaded_at` records when each county was loaded.
- Only loaded counties are checked. Everywhere else, flood zones are listed as not checked.
- The tests need a real PostGIS server, so they run separately from the default suite.
- Splits are not moved to avoid a floodway. A split line that would work elsewhere may be missed.
