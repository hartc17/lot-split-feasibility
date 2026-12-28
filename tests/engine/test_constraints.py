"""Land where nothing can be built, and warnings about the rest. Feet, with the road along y=0."""

import pytest
from shapely.geometry import LineString, Polygon, box

from app.engine.calculator import calculate_subdivision_scenarios
from app.engine.manual_split import evaluate_manual_split
from app.engine.types import (
    ConstraintInput,
    ConstraintSeverity,
    ConstraintType,
    LotLayoutType,
    ParcelGeometryInput,
    RiskCategory,
    StructureInput,
    ZoningRulesInput,
)
from tests.fixtures.parcels import fixture_6_flood_zone


def _zoning(**overrides) -> ZoningRulesInput:
    rules = dict(
        min_lot_area_sqft=5000,
        min_lot_width_ft=50,
        setback_front_ft=20,
        setback_side_ft=5,
        setback_rear_ft=20,
        requires_public_road_frontage=True,
        allows_flag_lots=False,
        minor_subdivision_threshold=4,
    )
    return ZoningRulesInput(**{**rules, **overrides})


def _parcel(width: float, depth: float) -> ParcelGeometryInput:
    return ParcelGeometryInput(
        boundary=box(0, 0, width, depth),
        frontage_edge=LineString([(0, 0), (width, 0)]),
        zoning_district_code="R-1",
    )


def _floodway(area: Polygon) -> ConstraintInput:
    return ConstraintInput(
        constraint_type=ConstraintType.FLOOD_ZONE,
        severity=ConstraintSeverity.BLOCKING,
        geometry=area,
        label="a floodway",
    )


def test_a_lot_line_is_moved_to_leave_every_lot_room_beside_a_floodway():
    # Halving at x=100 would leave the right lot in the floodway. A line further left works.
    parcel, floodway = _parcel(200, 150), _floodway(box(105, 0, 200, 150))
    result = calculate_subdivision_scenarios(parcel, _zoning(), [floodway], [])
    (scenario,) = result.scenarios
    assert scenario.lot_layout_type is LotLayoutType.UNEVEN_SPLIT
    line = scenario.resulting_lots[0].geometry.bounds[2]
    assert evaluate_manual_split(
        parcel, [LineString([(line, 0), (line, 150)])], _zoning(), [], [floodway]
    ).all_lots_viable


def test_a_flag_lot_is_deepened_to_leave_room_beside_a_floodway():
    zoning = _zoning(allows_flag_lots=True, flag_lot_min_access_strip_ft=20)
    floodway = _floodway(box(0, 0, 80, 100))
    result = calculate_subdivision_scenarios(_parcel(80, 300), zoning, [floodway], [])
    (scenario,) = result.scenarios
    assert scenario.lot_layout_type is LotLayoutType.FLAG_LOT


@pytest.mark.parametrize("top", [0, 24], ids=["nowhere", "under_400_sqft"])
def test_a_floodway_with_no_room_beside_it_is_the_reason_given(top: float):
    floodway = _floodway(box(0, top, 120, 150))
    result = calculate_subdivision_scenarios(_parcel(120, 150), _zoning(), [floodway], [])
    assert result.scenarios == []
    (reason,) = result.disqualifying_flags
    assert reason.category is RiskCategory.FLOOD_ZONE_EXPOSURE
    assert "because of a floodway" in reason.message


def test_a_floodway_is_taken_out_of_the_buildable_area_and_flagged():
    parcel, zoning, structures, constraints = fixture_6_flood_zone()
    result = calculate_subdivision_scenarios(parcel, zoning, constraints, structures)
    (scenario,) = result.scenarios
    for lot in scenario.resulting_lots:
        assert lot.buildable_area.intersection(constraints[0].geometry).area < 0.01
    assert [f.message for f in scenario.risk_flags] == ["In a floodway: Lot 1 (34%), Lot 2 (34%)."]


def test_a_lot_that_already_has_a_house_may_lie_in_a_floodway():
    house = StructureInput(footprint=box(10, 30, 45, 60))
    floodway = _floodway(box(0, 0, 60, 150))
    result = calculate_subdivision_scenarios(_parcel(120, 150), _zoning(), [floodway], [house])
    assert result.scenarios


def test_a_wetland_warns_but_does_not_block():
    wetland = ConstraintInput(
        constraint_type=ConstraintType.WETLAND,
        severity=ConstraintSeverity.SIGNIFICANT,
        geometry=box(70, 100, 120, 150),
        label="a wetland",
    )
    result = calculate_subdivision_scenarios(_parcel(120, 150), _zoning(), [wetland], [])
    (scenario,) = result.scenarios
    assert RiskCategory.WETLAND_EXPOSURE in [f.category for f in scenario.risk_flags]


def test_a_house_and_a_floodway_that_each_rule_out_a_split_are_both_named():
    house = StructureInput(footprint=box(40, 40, 60, 80))
    floodway = _floodway(box(50, 0, 100, 150))
    result = calculate_subdivision_scenarios(_parcel(100, 150), _zoning(), [floodway], [house])
    assert result.scenarios == []
    (reason,) = result.disqualifying_flags
    assert "existing structures, and also by a floodway" in reason.message
