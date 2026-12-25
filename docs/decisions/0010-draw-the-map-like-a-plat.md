# 10. Draw the map like a plat

**Date:** 2026-12-24
**Partly replaced by:** [decision 11](0011-look-like-an-investment-firm.md), which changes the colors, typeface and surfaces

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

Draw the map like a recorded plat, the drawing a real lot split ends in, and keep the interface around it soft and modern.

On the map:

- **Heavy ink lines** for the parcel and its new lots. Existing things are light: the base map has no color, and buildings are gray.
- **Lots are numbered in circles** and tinted like an old plat book. None is blue, because blue is flood water.
- **Side lengths run along the sides,** outside the lot.
- **Pink means the user's mark.** Survey crews mark temporary points in pink. Here it is the road side, split lines and corners being edited.

Around the map:

- **Tone and space separate things, not lines.** The map and the panel are rounded surfaces on a pale background.
- **Green is for actions,** and a result card takes the color of its verdict.
- **One typeface,** National Park, drawn from the lettering on park signs. It is served with the app under the Open Font License.

The first version used black rules, square corners and a ruled title block everywhere.
The owner found that it read like a scanned form, so that look now stays on the map.

Navigation is one line in the header: Sites, then the name of the open site with its menu.
Results start with the answer, such as "Fits 2 lots", and the score comes after it.

## Consequences

- Colors and lettering live in `COLORS` and `FONT` in `frontend/src/config.js`, because the map draws on a canvas and cannot read the theme.
- A new color needs a meaning. Pink is not for decoration.
- The font adds about 39 KB to the first visit.
