# 14. Fill in zoning rules only when they surely apply

**Date:** 2026-12-28

## Context

Typing in the lot rules was the slowest step, and the one where a user is most likely to give up.
Raleigh publishes its zoning map, and its code lists the lot rules for each district in one table.

A district's table is not always the whole story.
In parts of Raleigh a neighborhood conservation overlay sets its own lot size, up to 108,900 sq ft where the district alone asks for 10,000.
A transit overlay replaces the district's lot rules, and the airport overlay allows no new homes.
Filling in the district's numbers there would give a confident wrong answer.

## Decision

**The map is asked live, through our server.**
Each city is a row in `zoning_sources`, with its layers, field names, terms and coverage, so adding one needs no Python.
The city's terms allow reuse at the user's own risk, and let the city withdraw the data.
Its map server asks crawlers to stay away, so the app asks only about a parcel a user opened, and never copies the map.

**Lot rules are entered by hand from the code.**
A row without a section, a link and the date it was checked is never used.
Codes are matched exactly, and a district without a row is named but not guessed.
The date is shown next to the rules instead of hiding old ones, because the reader can judge it and follow the link.

**Overlays are looked up with the district, and nothing is filled in when:**

- an overlay sets or replaces the lot rules
- the parcel is in two districts
- part of the parcel is outside the map
- the overlay layers did not answer

The user is told why, with a link.
Conditional zoning keeps the district's rules, with a warning and a link to the conditions.
In all these cases except a failed lookup, the verdict is at most "Pursue with caution".

**A second district counts from 2 ft inside the parcel.**
Of 238 real parcels, every stray overlap from lines that do not quite match reached 1 ft or less.

**Rules the engine cannot test are listed as not checked.**
For Raleigh these are the side street setback, keeping the lot width for the whole depth, matching the neighbors' front setback, and flag lots for tiny houses.

**The browser sends back only codes and names.**
The server looks up the rules, links and effects again for each result, so a shared report cannot carry a link someone else put there.

## Consequences

- A saved report keeps the source of its rules, even after the rules change.
- Values the user typed are never replaced, and results name each rule that differs from the code.
- Raleigh's residential parking overlay is not looked up, because it only sets where cars can park.
- The engine tests lot depth and density too ([decision 15](0015-measure-depth-straight-back-from-the-road.md)).
