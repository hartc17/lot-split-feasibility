# 10. Draw the app like a plat

**Date:** 2026-12-24

## Context

The app worked, but it looked like any other web app: blue buttons, rounded cards and pill labels.
An open site also showed two "Sites" links within an inch of each other.

What other work suggests:

| Source | Finding |
|---|---|
| [Nielsen Norman Group](https://www.nngroup.com/articles/duplicate-links/) | Links that repeat a destination make people compare choices that are the same. Use one link in an expected place |
| [Felt](https://help.felt.com/getting-started/tour-the-interface) | The map's name and actions sit in the top bar, which leaves the side panels for the work |
| [Linear](https://linear.app/now/behind-the-latest-design-refresh) | Navigation should not compete with the task |
| [Bellevue, Washington](https://bellevuewa.gov/sites/default/files/media/pdf_document/sd_7.pdf) and [Wisconsin](https://doa.wi.gov/DIR/_WI_Platting_Manual-Mapping_Requirements.pdf) plat rules | Heavy solid lines for boundaries and new lots, light lines for what already exists |

## Decision

Use the look of a recorded plat, the drawing a real lot split ends in.

- **Ink on paper.** Black-green lines, square corners and no shadows.
- **Pink means the user's mark.** Survey crews mark temporary points in pink. Here it is the road side, split lines, corners being edited and the current tab.
- **Lots are numbered in circles** and tinted like an old plat book. None is blue, because blue is flood water.
- **Existing things are light.** The base map has no color, and buildings are gray.
- **Facts sit in a ruled title block.** The side lengths run along the sides, outside the lot.
- **Open and filled circles** mean in progress and completed, as survey maps mark found and set points.
- **One typeface,** National Park, drawn from the lettering on park signs. It is served with the app under the Open Font License.

Navigation is one line in the header: Sites, then the name of the open site with its menu.
Results start with the answer, such as "Fits 2 lots", and the score comes after it.

## Consequences

- Colors and lettering live in `COLORS` and `FONT` in `frontend/src/config.js`, because the map draws on a canvas and cannot read the theme.
- A new color needs a meaning. Pink is not for decoration.
- The font adds about 39 KB to the first visit.
