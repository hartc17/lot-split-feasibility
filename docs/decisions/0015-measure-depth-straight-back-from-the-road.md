# 15. Measure lot depth straight back from the road

**Date:** 2026-12-28

## Context

Raleigh sets a minimum lot depth in every residential district, and allows one home per acre in R-1.
The app only listed both as rules to check yourself, so it could suggest lots the code refuses.

The depth the app showed was the distance from the road to the lot's farthest corner.
That is too much for a lot with a slanted rear line: 140 ft for a lot that is 100 ft deep on one side and 140 ft on the other.

Codes word depth differently.
Raleigh measures from the front line to the rear line, along a line midway between the side lines (UDO Sec. 1.5.2).

## Decision

**Depth is the average distance from the front line to the rear line, measured straight back from the road.**
Front and rear lines are told apart the same way as for setbacks.
On a lot with square corners or a slanted rear line, this equals Raleigh's midway line.

- A flag lot is measured without its access strip.
- A piece that does not reach the road is measured from its line facing the road.
- A lot without a clear front or rear line, such as a triangle, gets its area divided by its width.

**Density limits the number of lots, with one home on each.**
The limit is the whole parcel's acres times the homes per acre, rounded down.

**Both rules are optional.**
Many codes have neither, and an empty field means there is no such rule.

## Consequences

- When side lines meet the road at an angle, straight back is shorter than along the side lines. The app can then refuse a lot the code allows, which is safer than the reverse.
- When the rear line has steps, the average can differ from the depth at the middle of the lot.
- Raleigh also asks a lot to keep its minimum width for the whole minimum depth. The app only tests the width at the road, so it lists this as not checked.
- Sites saved before this change get empty fields, and their zoning is looked up again.
