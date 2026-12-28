"""Parcels on more than one road. Feet, before any rotation."""

import pytest
from shapely.geometry import LineString, box

from app.engine.calculator import calculate_subdivision_scenarios
from app.engine.inputs import extract_roads
from app.engine.manual_split import evaluate_manual_split
from app.engine.types import ParcelGeometryInput, StructureInput, ZoningRulesInput

_SOUTH, _EAST, _NORTH = 0, 1, 2


def _zoning(**overrides) -> ZoningRulesInput:
    rules = dict(
        min_lot_area_sqft=2500,
        min_lot_width_ft=50,
        setback_front_ft=10,
        setback_side_ft=5,
        setback_rear_ft=10,
        requires_public_road_frontage=True,
        allows_flag_lots=False,
        minor_subdivision_threshold=4,
    )
    return ZoningRulesInput(**{**rules, **overrides})


def _parcel(width: float, depth: float, sides: list[int]) -> ParcelGeometryInput:
    boundary = box(0, 0, width, depth, ccw=True)
    # shapely starts a box at its south-east corner, going north.
    edges = {_EAST: 0, _NORTH: 1, _SOUTH: 3}
    road, *others = extract_roads(boundary, [edges[side] for side in sides])
    return ParcelGeometryInput(
        boundary=boundary, frontage_edge=road, other_roads=others, zoning_district_code="R-1"
    )


def _most_lots(parcel: ParcelGeometryInput, zoning: ZoningRulesInput) -> int:
    result = calculate_subdivision_scenarios(parcel, zoning, [], [])
    return max((s.num_resulting_lots for s in result.scenarios), default=1)


def test_the_side_line_between_two_roads_is_not_frontage():
    # Each lot would have 60 ft on one road, under the 80 ft minimum.
    assert _most_lots(_parcel(60, 240, [_SOUTH, _NORTH]), _zoning(min_lot_width_ft=80)) == 1


def test_frontage_on_two_streets_is_not_added_together():
    assert _most_lots(_parcel(45, 120, [_SOUTH, _EAST]), _zoning(min_lot_width_ft=70)) == 1


@pytest.mark.parametrize("sides", [[_EAST], [_SOUTH, _EAST]])
def test_marking_a_second_street_does_not_lose_lots(sides: list[int]):
    assert _most_lots(_parcel(100, 200, sides), _zoning(min_lot_area_sqft=5000)) == 4


def test_the_front_setback_applies_along_every_road():
    result = calculate_subdivision_scenarios(
        _parcel(100, 200, [_SOUTH, _EAST]), _zoning(min_lot_area_sqft=5000), [], []
    )
    for scenario in result.scenarios:
        for lot in scenario.resulting_lots:
            assert lot.buildable_area.bounds[1] >= 10 - 0.01


def test_a_drawn_lot_may_face_either_road():
    parcel = _parcel(60, 240, [_SOUTH, _NORTH])
    result = evaluate_manual_split(parcel, [LineString([(0, 120), (60, 120)])], _zoning())
    assert result.all_lots_viable
    assert [round(lot.frontage_ft) for lot in result.lots] == [60, 60]


@pytest.mark.parametrize(("house_bottom", "fits"), [(145, False), (151, True)])
def test_a_drawn_line_between_two_roads_is_a_rear_line_for_both_lots(house_bottom, fits):
    # The back lot faces the north road, so the line at y=120 is behind its house.
    zoning = _zoning(setback_front_ft=20, setback_rear_ft=30)
    house = StructureInput(footprint=box(10, house_bottom, 50, 200))
    result = evaluate_manual_split(
        _parcel(60, 240, [_SOUTH, _NORTH]), [LineString([(0, 120), (60, 120)])], zoning, [house]
    )
    assert result.all_lots_viable is fits
