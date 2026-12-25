# 12. Sides instead of edges, and answers that update

**Date:** 2026-12-25

## Context

The side panel was tested by looking up a real lot, 212 Maywood Avenue in Raleigh, and setting it up as a first-time user would.

- The panel listed parcel edges as "Edge 1" to "Edge 5". The parcel data draws the 75 ft north side as two edges, so one click marked only 50 ft of it. The check then answered for the wrong width. The sample parcel, a plain rectangle, has 12 edges.
- Changing one zoning rule removed the answer, closed the results and needed another check.
- The check button was disabled without a road side, and pressing Enter during the building lookup did nothing.
- On a laptop the list of edges pushed the zoning form to the bottom of the screen.

What the research says:

| Source | Finding |
|---|---|
| [Baymard Institute](https://baymard.com/blog/accordion-checkout-usability) | Finished steps should shrink to a summary with a way to edit. People in eye-tracking tests kept looking back at the summaries |
| [Smashing Magazine](https://www.smashingmagazine.com/2021/08/frustrating-design-patterns-disabled-buttons/) | Disabled buttons do not say what is wrong. Keep the button working and point to the problem |
| [Nielsen Norman Group](https://www.nngroup.com/articles/progressive-disclosure/) | Show what people often need first, and move rarely used options to a second level |

## Decision

- **The user picks sides, not edges.** Edges that run on within 20 degrees of each other are one side, up to a 45 degree turn in all, and each side is named by the way it faces. The browser groups them, and the API still takes edge numbers.
- **The road step shrinks to a summary** once a side is picked.
- **The answer updates by itself** after the first check, 0.7 seconds after the last change. It stays at the foot of the panel, so the user can try other rules and watch it. A changed site never shows an old answer.
- **The check button always responds.** It goes to the first thing that is missing, or waits for the building lookup and then runs.
- **Rarely changed rules are folded,** with a sentence that says what is assumed.
- **Rules can be copied from another site,** because sites in the same district share them.
- **Results leave out what repeats.** The parts of the score are hidden when no layout fits, because each only says so again.

## Consequences

- A user cannot mark only part of a straight side as the road.
- Each pause while changing rules sends a check to the server.
- Sites saved with part of a side marked count the whole side from their next check.
