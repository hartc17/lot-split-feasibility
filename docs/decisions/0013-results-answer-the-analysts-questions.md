# 13. Results answer the analyst's questions in order

**Date:** 2026-12-25

## Context

The results were eleven small sections of equal weight.
The lot sizes appeared three times counting the map, the first thing after the answer was a general warning, and "100 of 100" stood far above the list of what was not checked.
A parcel that is 87% floodway was rated "Pursue", with the flood warning far down the page.
The headline could say "up to 5 lots" while the table and map opened on a 2-lot split.

## Decision

The results follow the questions of someone screening a deal:

1. **What is the answer, and what is wrong with it?** The verdict, the number of lots, and every problem with the layout in one line each.
2. **What do I get, and how tight is it?** Each lot next to the minimums, with how much it has to spare and how much of it is built on. The user's own split comes first when there is one. Results open on the layout with the most lots.
3. **What was checked?** One list, with what was found.
4. **What was not, and who can answer it?** One list, with a first step for each.
5. **The score** comes last and is folded. It rates the simplest layout and covers only what was checked, and it says so.

The verdict is at most "Pursue with caution" when the best split carries a serious risk, such as a floodway or a high-risk flood zone.
The score is an average, so one serious risk could hide behind good marks elsewhere.

## Consequences

- Saved reports keep the verdict they were saved with.
- A new check needs a line in `frontend/src/findings.js`, and a new unchecked risk needs a first step in `UNCHECKED_ADVICE`.
