# 8. Look parcels up in public layers

**Date:** 2026-12-24

## Context

A user had to upload a parcel file or trace the lot, and a traced lot is only as accurate as the tracing.
Counties and states publish parcel outlines, but on different terms, and the layers also hold owners' names.

| Layer | Covers | Terms | Usable |
|---|---|---|---|
| NC OneMap | All 100 North Carolina counties | "Free to use by anyone without restriction" | Yes |
| Wake County | One county | CC BY 4.0 | Yes, but NC OneMap includes it |
| Texas StratMap | Most of Texas | Public domain (CC0) | As a download. The live service refuses queries |
| Hays Central Appraisal District | One county | None published | No |

## Decision

Ask a public layer for the parcel at a point, through our server.
Each layer is a row in `parcel_sources`, with its address, its field names and the area it covers.
A PostGIS query picks the layer for a point, so adding a layer needs no Python.

Use only layers whose publisher allows it.
Request only the parcel number, the site address and the outline.

After an address search, take the parcel under the pin only if its house number matches.
In testing, the pin for 1208 Green Street in Raleigh fell on a parcel listed as 1230 Green Street.
Otherwise the user clicks the lot.

## Consequences

- Outside covered areas the user goes straight to tracing.
- Parcels that overlap, or that have several pieces, are refused, as in [decision 1](0001-reject-unclear-parcel-geometry.md).
- NC OneMap usually answers within a second, but in a test 9 of 58 requests took over 3 seconds.
  A second request sent at that point answered within about 2 seconds in 6 of the 9 cases.
  After 3 seconds the app therefore sends a second request, takes whichever answers first, and tells the user the server can be slow.
- If a layer is down the user is told so. It is never shown as "no parcel".
- The outlines are tax maps, not surveys, and can lag behind recent splits.
