# 4. Limit request and parcel size

**Date:** 2026-12-24

## Context

A public demo accepts uploads from anyone, without a login.
Nothing limited their size.
A country-sized shape would have made the server download thousands of building tiles.

## Decision

| Limit | Value |
|---|---|
| Request | 2 MB, and it must declare its size |
| Unzipped shapefile | 20 MB |
| Parcel boundary | 1,000 points, 0.1 degrees (about 10 km) across |

The parcel limits live in `single_parcel()`, so every format and endpoint shares them.
Requests are checked before their body is read.
File parsing runs in a worker thread, so one slow file does not hold up other users.

## Tradeoffs

- Very large ranches, and parcels traced along a detailed riverbank, must be simplified first.
- There is no limit on how often one visitor can call the app. The host is expected to handle that.
