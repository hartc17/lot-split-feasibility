"""Tests for Phase 11 building footprint checks in the engine."""

import pytest
from shapely.geometry import LineString, Polygon

from app.engine.calculator import calculate_subdivision_scenarios
from app.engine.manual_split import evaluate_manual_split
from app.engine.types import (
    ConstraintSeverity,
    ParcelGeometryInput,
    RiskCategory,
    StructureInput,
    ZoningRulesInput,
)


def _rect(width: float, depth: float) -> Polygon:
    return Polygon([(0, 0), (width, 0), (width, depth), (0, depth)])


def _frontage(width: float) -> LineString:
    return LineString([(0, 0), (width, 0)])


def _base_zoning(**overrides) -> ZoningRulesInput:
    defaults = dict(
        min_lot_area_sqft=5000,
        min_lot_width_ft=40,
        setback_front_ft=20,
        setback_side_ft=5,
        setback_rear_ft=20,
        requires_public_road_frontage=True,
        allows_flag_lots=False,
        minor_subdivision_threshold=4,
        min_road_frontage_ft=40,
    )
    defaults.update(overrides)
    return ZoningRulesInput(**defaults)


def _parcel(width: float = 80, depth: float = 125) -> ParcelGeometryInput:
    return ParcelGeometryInput(
        boundary=_rect(width, depth),
        frontage_edge=_frontage(width),
        zoning_district_code="R-1",
    )


def _structure(x0: float, y0: float, x1: float, y1: float) -> StructureInput:
    return StructureInput(footprint=Polygon([(x0, y0), (x1, y0), (x1, y1), (x0, y1)]))


# ── Check A: split line crosses structure ──────────────────────────────────────


def test_split_line_crosses_structure_raises_blocking_flag():
    parcel = _parcel()
    zoning = _base_zoning()
    # House spans x=20..60 across y=40..80 - the split line will bisect it
    structure = _structure(20, 40, 60, 80)
    # Vertical split at x=40 passes through the house
    split_line = LineString([(40, 0), (40, 125)])

    result = evaluate_manual_split(parcel, [split_line], zoning, existing_structures=[structure])

    categories = {f.category for f in result.flags}
    assert RiskCategory.SPLIT_LINE_CROSSES_STRUCTURE in categories
    blocking = [f for f in result.flags if f.category == RiskCategory.SPLIT_LINE_CROSSES_STRUCTURE]
    assert blocking[0].severity == ConstraintSeverity.BLOCKING


def test_split_line_misses_structure_no_flag():
    parcel = _parcel()
    zoning = _base_zoning()
    # House on the left side x=5..35, split at x=60 clears it
    structure = _structure(5, 40, 35, 80)
    split_line = LineString([(60, 0), (60, 125)])

    result = evaluate_manual_split(parcel, [split_line], zoning, existing_structures=[structure])

    categories = {f.category for f in result.flags}
    assert RiskCategory.SPLIT_LINE_CROSSES_STRUCTURE not in categories


def test_split_line_no_structures_no_flag():
    parcel = _parcel()
    zoning = _base_zoning()
    split_line = LineString([(40, 0), (40, 125)])

    result = evaluate_manual_split(parcel, [split_line], zoning, existing_structures=[])

    categories = {f.category for f in result.flags}
    assert RiskCategory.SPLIT_LINE_CROSSES_STRUCTURE not in categories


# ── Check B: setback violation (manual split proximity) ────────────────────────


def test_manual_split_setback_violation_structure_too_close():
    # Structure at x=5..38, split line at x=41 — distance = 3ft < 5ft-1ft=4ft → flag fires.
    # The split line does NOT cross the structure (it's to the right at x=41).
    parcel = _parcel(width=100, depth=125)  # wide enough that no eligibility gate fires
    zoning = _base_zoning(setback_side_ft=5)
    structure = _structure(5, 30, 38, 90)  # right edge at x=38
    split_line = LineString([(41, 0), (41, 125)])  # distance from structure = 3ft

    result = evaluate_manual_split(parcel, [split_line], zoning, existing_structures=[structure])

    categories = {f.category for f in result.flags}
    assert RiskCategory.EXISTING_STRUCTURE_SETBACK_VIOLATION in categories
    flag = next(
        f for f in result.flags if f.category == RiskCategory.EXISTING_STRUCTURE_SETBACK_VIOLATION
    )
    assert flag.severity == ConstraintSeverity.SIGNIFICANT
    assert RiskCategory.SPLIT_LINE_CROSSES_STRUCTURE not in categories


def test_manual_split_setback_satisfied_no_violation():
    # Structure at x=5..30, split line at x=41 — distance = 11ft >> 5ft → no flag.
    parcel = _parcel(width=100, depth=125)
    zoning = _base_zoning(setback_side_ft=5)
    structure = _structure(5, 30, 30, 90)
    split_line = LineString([(41, 0), (41, 125)])

    result = evaluate_manual_split(parcel, [split_line], zoning, existing_structures=[structure])

    categories = {f.category for f in result.flags}
    assert RiskCategory.EXISTING_STRUCTURE_SETBACK_VIOLATION not in categories


def test_manual_split_crossing_takes_priority_over_proximity():
    # When the line crosses the structure, SPLIT_LINE_CROSSES_STRUCTURE fires, not setback.
    parcel = _parcel()
    zoning = _base_zoning(setback_side_ft=5)
    structure = _structure(20, 40, 60, 80)
    split_line = LineString([(40, 0), (40, 125)])  # crosses the structure

    result = evaluate_manual_split(parcel, [split_line], zoning, existing_structures=[structure])

    categories = {f.category for f in result.flags}
    assert RiskCategory.SPLIT_LINE_CROSSES_STRUCTURE in categories
    assert RiskCategory.EXISTING_STRUCTURE_SETBACK_VIOLATION not in categories


def test_manual_split_crossing_structure_is_not_viable():
    line = LineString([(40, 0), (40, 125)])
    result = evaluate_manual_split(
        _parcel(), [line], _base_zoning(), existing_structures=[_structure(35, 40, 45, 60)]
    )
    assert not result.all_lots_viable


def test_manual_split_too_close_to_structure_is_not_viable():
    line = LineString([(50, 0), (50, 125)])
    result = evaluate_manual_split(
        _parcel(width=100), [line], _base_zoning(), existing_structures=[_structure(20, 40, 48, 60)]
    )
    assert not result.all_lots_viable


def test_manual_split_short_line_checks_the_whole_cut():
    # Drawn only near the road, but the cut runs to the back and through the house.
    line = LineString([(40, 0), (40, 10)])
    result = evaluate_manual_split(
        _parcel(), [line], _base_zoning(), existing_structures=[_structure(35, 40, 45, 60)]
    )
    assert RiskCategory.SPLIT_LINE_CROSSES_STRUCTURE in {f.category for f in result.flags}


def test_no_structures_no_setback_flag():
    parcel = _parcel()
    zoning = _base_zoning()
    result = calculate_subdivision_scenarios(parcel, zoning, [], [])
    all_flags = list(result.disqualifying_flags)
    for s in result.scenarios:
        all_flags.extend(s.risk_flags)
    categories = {f.category for f in all_flags}
    assert RiskCategory.EXISTING_STRUCTURE_SETBACK_VIOLATION not in categories


# ── Check C: lot coverage ──────────────────────────────────────────────────────


def test_existing_coverage_exceeds_maximum_flag():
    # Parcel 80x125 = 10,000 sqft. Structure 30x30 = 900 sqft in left lot (5000 sqft).
    # Coverage = 900/5000 = 18%. Max = 15%.
    parcel = _parcel()
    zoning = _base_zoning(max_lot_coverage_pct=0.15)
    # Structure at x=5..35, y=30..60 - centroid at x=20 (in left lot after x=40 split)
    structure = _structure(5, 30, 35, 60)

    result = calculate_subdivision_scenarios(parcel, zoning, [], [structure])

    all_flags = list(result.disqualifying_flags)
    for s in result.scenarios:
        all_flags.extend(s.risk_flags)
    categories = {f.category for f in all_flags}

    assert RiskCategory.EXISTING_COVERAGE_EXCEEDS_MAXIMUM in categories
    flag = next(
        f for f in all_flags if f.category == RiskCategory.EXISTING_COVERAGE_EXCEEDS_MAXIMUM
    )
    assert flag.severity == ConstraintSeverity.SIGNIFICANT


def test_coverage_under_maximum_no_flag():
    # Same structure but max_lot_coverage_pct = 0.25 (25%) - 18% is fine
    parcel = _parcel()
    zoning = _base_zoning(max_lot_coverage_pct=0.25)
    structure = _structure(5, 30, 35, 60)

    result = calculate_subdivision_scenarios(parcel, zoning, [], [structure])

    all_flags = list(result.disqualifying_flags)
    for s in result.scenarios:
        all_flags.extend(s.risk_flags)
    categories = {f.category for f in all_flags}

    assert RiskCategory.EXISTING_COVERAGE_EXCEEDS_MAXIMUM not in categories


def test_no_max_coverage_pct_no_coverage_flag():
    # max_lot_coverage_pct = None means not checked
    parcel = _parcel()
    zoning = _base_zoning()  # no max_lot_coverage_pct
    # Large structure covering half the left lot
    structure = _structure(0, 0, 40, 125)

    result = calculate_subdivision_scenarios(parcel, zoning, [], [structure])

    all_flags = list(result.disqualifying_flags)
    for s in result.scenarios:
        all_flags.extend(s.risk_flags)
    categories = {f.category for f in all_flags}

    assert RiskCategory.EXISTING_COVERAGE_EXCEEDS_MAXIMUM not in categories


def test_coverage_fields_populated_on_lot_results():
    parcel = _parcel()
    zoning = _base_zoning()
    # Structure at x=5..35, y=30..60 in left lot; centroid at x=20
    structure = _structure(5, 30, 35, 60)

    result = calculate_subdivision_scenarios(parcel, zoning, [], [structure])

    assert result.scenarios, "Expected at least one scenario"
    scenario = result.scenarios[0]
    total_coverage = sum(lot.existing_coverage_sqft for lot in scenario.resulting_lots)
    assert total_coverage == pytest.approx(structure.footprint.area, rel=0.01)


def test_coverage_fields_zero_with_no_structures():
    parcel = _parcel()
    zoning = _base_zoning()

    result = calculate_subdivision_scenarios(parcel, zoning, [], [])

    assert result.scenarios
    for lot in result.scenarios[0].resulting_lots:
        assert lot.existing_coverage_sqft == 0.0
        assert lot.existing_coverage_pct == 0.0


# ── Manual split coverage ──────────────────────────────────────────────────────


def test_manual_split_coverage_computed_per_lot():
    parcel = _parcel()
    zoning = _base_zoning()
    # Structure in left lot (centroid at x=20)
    structure = _structure(5, 30, 35, 60)
    split_line = LineString([(40, 0), (40, 125)])

    result = evaluate_manual_split(parcel, [split_line], zoning, existing_structures=[structure])

    assert len(result.lots) == 2
    left_lot = min(result.lots, key=lambda lot: lot.geometry.centroid.x)
    right_lot = max(result.lots, key=lambda lot: lot.geometry.centroid.x)

    assert left_lot.existing_coverage_sqft == pytest.approx(structure.footprint.area, rel=0.01)
    assert right_lot.existing_coverage_sqft == pytest.approx(0.0, abs=1.0)


# ── Suggested lot lines keep the full setback when they can ───────────────────


def test_suggested_split_keeps_full_setback_when_a_valid_line_exists():
    # Halving at x=50 would pass 4.5 ft from the house; moving the line half a foot fixes it.
    house = _structure(54.5, 40, 90, 80)

    result = calculate_subdivision_scenarios(_parcel(100, 150), _base_zoning(), [], [house])

    left_lot = min(
        result.scenarios[0].resulting_lots, key=lambda lot: lot.geometry.centroid.x
    ).geometry
    assert left_lot.bounds[2] <= 49.5 + 0.01


def test_suggested_split_allows_for_imprecise_outline_when_no_line_keeps_full_setback():
    # Each lot needs 40 of the 80 ft, so x=40 is the only line, 4.5 ft from the house.
    house = _structure(44.5, 40, 75, 80)

    result = calculate_subdivision_scenarios(_parcel(80, 150), _base_zoning(), [], [house])

    assert result.scenarios[0].num_resulting_lots == 2


def test_suggested_flag_lot_keeps_full_setback_when_a_valid_line_exists():
    # The shallowest front lot is 5000 / 50 = 100 ft deep, 4.5 ft short of the house.
    parcel = _parcel(70, 300)
    zoning = _base_zoning(allows_flag_lots=True, flag_lot_min_access_strip_ft=20)
    house = _structure(25, 104.5, 60, 130)

    result = calculate_subdivision_scenarios(parcel, zoning, [], [house])

    lots = result.scenarios[0].resulting_lots
    new_line = lots[0].geometry.boundary.intersection(lots[1].geometry.boundary)
    assert new_line.distance(house.footprint) >= 5 - 0.01


# ── Check D: the setback depends on which side of its lot a building faces ─────


def test_flag_lot_line_behind_a_house_keeps_the_rear_setback():
    zoning = _base_zoning(
        min_lot_width_ft=50,
        min_road_frontage_ft=50,
        setback_rear_ft=30,
        allows_flag_lots=True,
        flag_lot_min_access_strip_ft=20,
    )
    house = _structure(26, 40, 69, 100)
    result = calculate_subdivision_scenarios(_parcel(75, 300), zoning, [], [house])
    (scenario,) = result.scenarios
    front_lot = scenario.resulting_lots[0].geometry
    assert front_lot.bounds[3] >= 100 + 30


@pytest.mark.parametrize(
    ("house", "fits"),
    [
        (_structure(20, 40, 60, 115), False),  # 6 ft in front of the line: rear setback is 30
        (_structure(20, 40, 60, 85), True),
        (_structure(20, 130, 60, 180), False),  # 9 ft behind the line: front setback is 20
        (_structure(20, 145, 60, 180), True),
    ],
    ids=["rear_too_close", "rear_clear", "front_too_close", "front_clear"],
)
def test_drawn_line_across_the_parcel_uses_front_and_rear_setbacks(house, fits):
    zoning = _base_zoning(setback_rear_ft=30, requires_public_road_frontage=False)
    line = LineString([(0, 121), (75, 121)])
    result = evaluate_manual_split(_parcel(75, 300), [line], zoning, existing_structures=[house])
    too_close = RiskCategory.EXISTING_STRUCTURE_SETBACK_VIOLATION in [
        f.category for f in result.flags
    ]
    assert too_close is not fits
    assert result.all_lots_viable is fits


# ── Check E: a drawn line has to cut the parcel ────────────────────────────────


def _split(lines: list[LineString]) -> tuple[int, bool, bool]:
    result = evaluate_manual_split(_parcel(width=100), lines, _base_zoning())
    is_flagged = RiskCategory.SPLIT_LINE_MISSES_PARCEL in [f.category for f in result.flags]
    return len(result.lots), result.all_lots_viable, is_flagged


_CUT = LineString([(50, 0), (50, 125)])
_MISS = LineString([(150, 0), (150, 125)])


def test_a_line_that_misses_the_parcel_is_not_a_split_that_fits():
    assert _split([_MISS]) == (1, False, True)


def test_a_line_that_misses_is_pointed_out_beside_one_that_cuts():
    assert _split([_CUT, _MISS]) == (2, True, True)


def test_a_line_that_cuts_is_not_flagged():
    assert _split([_CUT]) == (2, True, False)
