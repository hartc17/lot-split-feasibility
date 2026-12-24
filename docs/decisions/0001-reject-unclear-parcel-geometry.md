# 1. Reject unclear parcel geometry instead of guessing

**Date:** 2026-12-24

## Context

Shapefile upload rejected every valid file because of a file-extension check that could never pass.
Fixing it exposed a wider problem.
All three parsers guessed when an upload was unclear: they took the first feature, or the largest part of a multi-part polygon.
Self-crossing boundaries were accepted as they were.

## Decision

An upload must hold exactly one valid polygon, checked by `single_parcel()` for every format.
Shapefiles must include a `.prj`, and are converted to WGS84 from the coordinate system it names.
Anything else is rejected with a message saying what to fix.

## Tradeoffs

- Users with a county-wide export must first select one parcel in their GIS software.
- Parcels that really are split in two, for example by a road, are not supported.
- A `.prj` could sometimes be guessed from the coordinates, but a wrong guess would screen the wrong land without any warning.
