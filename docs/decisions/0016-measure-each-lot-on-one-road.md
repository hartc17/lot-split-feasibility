# 16. Measure each lot on one road

**Date:** 2026-12-28

## Context

A user can mark more than one side of a parcel as road.
The app joined every marked side into one line, and filled any unmarked side between them.
A 60 by 240 ft parcel with a road at each end then counted 180 ft of frontage for each half.
On a corner lot, the frontage and direction came from a line cutting across the corner.

## Decision

**Marked sides are separated into roads.**
Sides that follow each other are one road until it turns 50 degrees or more, measured 30 ft either way.
That finds a rounded street corner, and leaves a cul-de-sac whole.
A gap is filled only when it is under 10 ft, or when the road runs straight through it.

**Suggested lots all face one road.**
The engine tries each road and keeps the one that fits the most lots.
Between equal answers it prefers one without a flag lot, then the longest road.

**A lot the user draws may face any marked road.**
It is measured on a road where it meets the rules, if there is one.

**The front setback applies along every marked road.**

## Consequences

- Frontage on two streets is never added together.
- Some codes allow a smaller setback on the side street of a corner lot. The app can then refuse a lot the code allows, which is safer than the reverse.
- The app does not suggest splitting a parcel between two parallel roads into a lot on each. The user can draw that line and have it checked.
