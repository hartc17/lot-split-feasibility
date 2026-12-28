# Phase 15: Zoning data

**Status:** Slices 1 to 3 are done for Raleigh, in one branch. Slice 4 is next.
They were built together because overlays can change the lot size, so filling in rules without them would have been wrong.
[Decision 14](../../decisions/0014-fill-in-zoning-rules-only-when-sure.md) records the choices made.

Goal: when a parcel loads, show its zoning district and fill in the rules for that district, with a source for each one.
Start with Raleigh, then add other Wake County towns.

Outside covered areas the user looks up the rules and types them in, and that stays possible everywhere.

## What is available

Checked on 2026-12-24.

There are two separate things to get: which district a parcel is in, and what that district requires.
Many places publish the first as a map layer.
No statewide source was found for the second.

**District maps**

| Layer | Terms | Usable |
|---|---|---|
| [Raleigh](https://maps.raleighnc.gov/arcgis/rest/services/Planning/Zoning/MapServer/0) | Open Raleigh Data Policy: use at your own risk, and the city may withdraw it | Yes |
| [Wake County and its towns](https://maps.wake.gov/arcgis/rest/services/Planning/Zoning/MapServer) | CC BY 4.0 on the county layer. Check each town's layer | Yes, with credit |
| [Asheville](https://gis.ashevillenc.gov/server/rest/services/Districts/ZoningDistricts/FeatureServer/11) | Public domain (PDDL) | Yes |
| [Charlotte](https://gis.charlottenc.gov/arcgis/rest/services/PLN/Zoning/MapServer/0) | CC BY-NC-SA 4.0 | Non-commercial use only. Ask the owner first |
| Greensboro, Winston-Salem, Buncombe County | None stated | Not until the publisher confirms |
| Orange County | Limited to county staff | No |

**District rules**

| Source | What it has | Usable |
|---|---|---|
| Each town's code, such as the [Raleigh UDO](https://udo.raleighnc.gov/sec-221-detached-house) | The rules themselves, as text | Yes, read and entered by hand |
| [National Zoning Atlas](https://zoningatlas.org/north-carolina) | A North Carolina page. Download, terms and fields not confirmed | Unknown |
| [NC zoning jurisdictions](https://zenodo.org/records/10028554) | A list of 488 jurisdictions, without their district rules | Only to see who has zoning |
| [Predicted zoning maps](https://zenodo.org/records/8136886) | Machine-learning predictions | No. A guess must not look like a rule |

## Design

**Acquisition**

- Ask the district layer live, through our server, as [parcel lookup](../../decisions/0008-public-parcel-layers.md) does.
- Each layer is a database row with its address, field names, terms and coverage. Adding a layer needs no Python.
- Ask with the parcel's outline, not one point, so a parcel in two districts is noticed.
- Enter district rules by hand from the published code, as rows in `zoning_districts`.
- Each row needs the section it came from and the date it was checked. A row without both is not used.
- Match district codes exactly, through an explicit list. Never guess from a similar code.

**Access**

- One endpoint takes a parcel outline and returns its districts, the rules on file, their sources and any warnings.
- The form fills in only fields the user has not changed, and every value stays editable.
- The form shows the district, a link to the code section and the date checked.
- A saved report keeps the source of its rules, so it still makes sense after the rules change.

**What the user is told**

| Situation | What happens |
|---|---|
| District found, rules on file | Fill in the form and show the source |
| District found, no rules on file | Show the district and leave the rule fields blank |
| Conditional zoning | Warn that the property has its own conditions, and link to them when the layer does |
| Two or more districts | Name them all and fill in nothing |
| Overlay that sets its own lot rules | Name it and fill in nothing |
| Other overlay | Fill in the rules, and say what the overlay adds |
| Area not covered | The form works as it does today |
| Layer down | Say so. Never show it as "no zoning" |

## Slices

Each slice is one branch and one PR.

### Slice 1: Find the district

- [x] Test real Raleigh parcels first: ordinary, conditional, in two districts, and on a district boundary
- [x] Decide how much overlap counts as a second district, since zoning lines and parcel lines do not match exactly
- [x] Table for zoning layers, with Raleigh as its first row
- [x] Lookup endpoint, and the district, credit and warnings in the form
- [x] Decision note on live lookup and terms

### Slice 2: Fill in the rules for Raleigh

- [x] Check that `jurisdictions` and `zoning_districts` fit. They date from the original design and no request uses them
- [x] Enter R-1, R-2, R-4, R-6 and R-10 for detached houses, each checked against the UDO
- [x] Find which UDO rules the form cannot express, and tell the user about them
- [x] Fill in the form, with sources, and keep the source in saved reports
- [x] Tests that a row without a source or date is never used
- [x] Check the R-6 parcels in the [validation log](../../validation.md) still give the same answers

### Slice 3: Overlay districts

- [x] Find Raleigh's overlay layers and which of them change lot size, width or setbacks
- [x] Look them up, and warn when one applies

### Slice 4: More Wake County towns

- [ ] Confirm the terms of each town's layer
- [x] Test lot depth and density in the engine ([decision 15](../../decisions/0015-measure-depth-straight-back-from-the-road.md))
- [ ] Add one town per PR: its layer, its residential districts and a few checked parcels

## Risks

- **Rules go out of date.** The date checked is shown next to the rules.
- **Codes have exceptions.** The numbers are the standard case, and the report must keep saying so.
- **Entering rules is slow.** Its cost grows with every town, so cover a few places well.
- **A layer changes or disappears.** The user can always type the rules in.

## Open questions

- Can National Zoning Atlas data be downloaded and reused, and does it include lot size, width and setbacks?
- Is Charlotte's non-commercial licence acceptable for this project?
