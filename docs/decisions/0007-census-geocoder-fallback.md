# 7. Fall back to the Census geocoder for house numbers

**Date:** 2026-12-24

## Context

Address search used only OpenStreetMap's Nominatim, which places a house exactly but lacks many house numbers.

We searched for 42 random addresses from the US National Address Database.

| Service | Found the house |
|---|---|
| OpenStreetMap | 28 |
| US Census geocoder | 36 |
| Either | 38 |

For 9 of the 10 addresses only the Census found, OpenStreetMap returned nothing at all.
Census points were a median of about 150 ft from the address, and the worst was 2,125 ft away on a rural road.
The sample is small, and that database does not cover every county, so read these as rough shares.

## Decision

Search OpenStreetMap first.
If the search starts with a house number and no house is found, also ask the Census through `POST /v1/geocode`.
List Census matches first, and say on the search and on the map that the point is approximate.

## Consequences

- Both services are free and need no key.
- The Census does not allow browsers to call it from other sites, so the request goes through our server.
- The request is a POST, which keeps addresses out of the server's access log.
- The Census sometimes matches a similar street, so the user always picks from a list showing the matched address.
- Neither service knows a vacant lot that has no address yet. The user can still zoom in and trace it.
- A paid geocoder would find more, but needs an account and a budget.
