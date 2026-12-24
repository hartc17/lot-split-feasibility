# Validation log

18 real parcels, with the expected answer worked out from measurements before the app was run on them.
The expected answers were committed first, so the Git history shows they were not adjusted to fit.

## Result

The app gave the expected answer, with the right reason, for **17 of 18** parcels.
That covers 11 parcels that cannot be split and 6 that can.

| Problem found | Parcels | Status |
|---|---|---|
| It found 4 lots where 5 fit. For 3 or more lots it only tries equal widths, and here one lot must be wider than the rest. | R110483 | Open |
| The suggested line was 4.2 to 4.6 ft from a building when the rule is 5 ft, although a line that kept 5 ft was available. | R21450, 1703239478, 1703425523 | Fixed |

The second problem did not change any answer. It showed up when reading the suggested lot sizes.
The app allows 1 ft of error in building outlines, and it was using that allowance even when it did not need to.

`tests/validation/` repeats this check on every change, with the open problem marked as a known failure.

## Checked against aerial imagery

On 2026-12-24 the 7 parcels that can be split were compared with satellite imagery.

**One suggestion matches what was really built.**
On R21450 the building data shows one house, and the app suggested a new lot beside it.
The imagery shows that a second house has since been built there, with the suggested line running between the two.
The county still maps the land as one parcel, so this shows that a second home fits, not that a split was approved.

**The building data can be out of date.**
Neither Microsoft nor OpenStreetMap has that second house, or a warehouse that fills the middle of R110483.
The app cannot detect this, so every result that suggests a split asks the user to check the satellite map.
The sample parcel in the app is 1703425523, where the data and the imagery agree.

## Question asked

How many lots fit side by side along the road, if each one:

- meets the minimum area and road width
- has room for a house, or already has one
- keeps existing buildings clear of the new lot line by the side setback

## How the parcels were chosen

- **Kyle, Texas (UTM zone 14N):** 11 of the 12 sample parcels in `data/kyle_parcels/`.
  R14820 was left out because no public road touches it, and the app needs a road edge.
- **Raleigh, North Carolina (UTM zone 17N):** a fixed rule, to avoid picking easy ones.
  In one square area of southwest Raleigh, 26 parcels zoned R-6 have enough area for two lots.
  Sorted by parcel number, every fourth one was used.

## Sources

| What | Source |
|---|---|
| Kyle parcels | Hays County |
| Raleigh parcels and zoning | Wake County and City of Raleigh map services |
| Road each parcel faces | US Census TIGER roads |
| Buildings | Microsoft building footprints, saved with each case |
| Kyle R-1-3 rules: 5,540 sq ft, 50 ft wide, setbacks 20/5/10 ft | Chapter 53, chart 1, [as copied by Zoneomics](https://www.zoneomics.com/code/kyle-TX/chapter_2) |
| Raleigh R-6 rules: 6,000 sq ft, 50 ft wide, setbacks 10/5/20 ft | [Raleigh UDO 2.2.1](https://udo.raleighnc.gov/sec-221-detached-house) |

Setbacks are listed as front/side/rear.

## Expected answers

| Parcel | City | Expected | Working |
|---|---|---|---|
| R110479 | Kyle | 3 lots | 178.8 ft of road fits three 50 ft lots but not four. Each is about 59.6 x 244 ft, or 14,500 sq ft. |
| R110483 | Kyle | 5 lots | 291.3 ft of road. The lot at the shallow south end must be about 64 ft wide to reach 5,540 sq ft. The other 227 ft fits four lots of about 57 ft. |
| R116228 | Kyle | Cannot be split | 52.4 ft on a cul-de-sac. Two lots need 100 ft. |
| R121309 | Kyle | Cannot be split | 69.7 ft on a cul-de-sac. Two lots need 100 ft. |
| R161088 | Kyle | 2 lots | 136.4 ft of road fits two lots but not three. The parcel is over 280 ft deep, so area is not a limit. |
| R21445 | Kyle | Cannot be split | 40.7 ft on a cul-de-sac. Two lots need 100 ft. |
| R21446 | Kyle | Cannot be split | 83.9 ft of road. Two lots need 100 ft. |
| R21450 | Kyle | 2 lots | 132.5 ft of road. The house starts 61.1 ft along it, so a cut between 50 and 56 ft leaves both lots wide enough and the house 5 ft clear. |
| R21451 | Kyle | Cannot be split | 42.6 ft on a cul-de-sac. Two lots need 100 ft. |
| R21452 | Kyle | Cannot be split | 53.2 ft on a cul-de-sac. Two lots need 100 ft. |
| R28149 | Kyle | Cannot be split | 100.5 ft of road, so the cut must fall between 50.0 and 50.5 ft. The house covers 28.6 to 76.1 ft. |
| 1703231205 | Raleigh | 2 lots | 141 ft of road, but 14,385 sq ft only has the area for two 6,000 sq ft lots. |
| 1703239478 | Raleigh | 2 lots | 150.9 ft of road, with buildings at 14.6 to 41.9 ft and 72.4 to 133.9 ft. A cut between 62.2 and 67.4 ft passes between them and leaves both lots over 6,000 sq ft. |
| 1703330738 | Raleigh | Cannot be split | 98.2 ft of road, 1.8 ft less than two lots need. |
| 1703335608 | Raleigh | Cannot be split | 46.1 ft of road. Two lots need 100 ft. |
| 1703415971 | Raleigh | Cannot be split | 96.5 ft of road, 3.5 ft less than two lots need. |
| 1703425523 | Raleigh | 2 lots | 151.4 ft of road, with buildings at 42.8 to 64.5 ft and 79.3 to 116.8 ft. A cut between 69.5 and 74.3 ft passes between them. |
| 1703522426 | Raleigh | Cannot be split | 48.8 ft of road. Two lots need 100 ft. |

## Limits of this check

- The Kyle parcels are used in other tests, so some had been run during development. The Raleigh parcels had not.
- The Kyle parcels were not checked against the city zoning map. R-1-3 is used as an example rule set.
- It checks the app against the rules entered. It does not show that a city would approve any split.
- Flood zones, flag lots and side street setbacks are left out.
