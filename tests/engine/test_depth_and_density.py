"""Minimum lot depth and maximum density. All geometries in feet, frontage along y=0."""

from dataclasses import replace

import numpy as np
import pytest
from shapely.geometry import LineString, Polygon, box

from app.engine.calculator import calculate_subdivision_scenarios
from app.engine.geometry import lot_depth
from app.engine.manual_split import evaluate_manual_split
from app.engine.types import (
    LotLayoutType,
    ParcelGeometryInput,
    RiskCategory,
    StructureInput,
    ZoningRulesInput,
)

_ACRE = 43_560
_ZONING = ZoningRulesInput(
    min_lot_area_sqft=4000,
    min_lot_width_ft=40,
    setback_front_ft=10,
    setback_side_ft=5,
    setback_rear_ft=10,
    requires_public_road_frontage=True,
    allows_flag_lots=False,
    minor_subdivision_threshold=4,
)


def _parcel(boundary: Polygon, frontage_ft: float) -> ParcelGeometryInput:
    return ParcelGeometryInput(
        boundary=boundary,
        frontage_edge=LineString([(0, 0), (frontage_ft, 0)]),
        zoning_district_code="R-1",
    )


def _calculate(parcel, zoning, structures=()):
    return calculate_subdivision_scenarios(parcel, zoning, [], list(structures))


def _reasons(result) -> list[RiskCategory]:
    return [flag.category for flag in result.disqualifying_flags]


@pytest.mark.parametrize(
    ("corners", "expected"),
    [
        pytest.param([(0, 0), (50, 0), (50, 120), (0, 120)], 120, id="rectangle"),
        pytest.param([(0, 0), (50, 0), (50, 140), (0, 100)], 120, id="slanted rear line"),
        pytest.param([(0, 0), (50, 0), (90, 120), (40, 120)], 120, id="slanted side lines"),
        pytest.param([(0, 0), (50, 0), (25, 120)], 60, id="triangle"),
    ],
)
def test_depth_is_the_average_distance_from_front_to_rear(corners, expected):
    frontage = LineString([(0, 0), (50, 0)])
    assert lot_depth(Polygon(corners), frontage, np.array([0, 1])) == pytest.approx(expected)


def test_lots_as_deep_as_the_minimum_pass():
    result = _calculate(_parcel(box(0, 0, 100, 120), 100), replace(_ZONING, min_lot_depth_ft=120))
    assert result.scenarios
    assert result.disqualifying_flags == []


def test_lots_too_shallow_are_refused_with_the_reason():
    result = _calculate(_parcel(box(0, 0, 200, 90), 200), replace(_ZONING, min_lot_depth_ft=100))
    assert result.scenarios == []
    assert _reasons(result) == [RiskCategory.ZONING_DEPTH_SHORTFALL]
    assert "100 ft deep" in result.disqualifying_flags[0].message


def test_a_slanted_lot_is_not_judged_by_its_deepest_corner():
    slanted = Polygon([(0, 0), (100, 0), (100, 130), (0, 90)])
    result = _calculate(_parcel(slanted, 100), replace(_ZONING, min_lot_depth_ft=105))
    assert result.scenarios == []


def test_a_building_is_not_blamed_on_depth():
    house = StructureInput(footprint=box(20, 20, 80, 60))
    zoning = replace(_ZONING, min_lot_depth_ft=100)
    result = _calculate(_parcel(box(0, 0, 100, 120), 100), zoning, [house])
    assert _reasons(result) == [RiskCategory.EXISTING_STRUCTURE_CONFLICT]


def test_both_flag_lots_are_as_deep_as_the_minimum():
    zoning = replace(
        _ZONING, allows_flag_lots=True, flag_lot_min_access_strip_ft=20, min_lot_depth_ft=120
    )
    result = _calculate(_parcel(box(0, 0, 65, 250), 65), zoning)
    assert [s.lot_layout_type for s in result.scenarios] == [LotLayoutType.FLAG_LOT]
    assert all(lot.buildable_depth_ft >= 119.99 for lot in result.scenarios[0].resulting_lots)

    too_deep = _calculate(_parcel(box(0, 0, 65, 250), 65), replace(zoning, min_lot_depth_ft=130))
    assert too_deep.scenarios == []
    assert _reasons(too_deep) == [RiskCategory.ZONING_DEPTH_SHORTFALL]


def test_density_limits_the_number_of_lots():
    parcel = _parcel(box(0, 0, 3 * _ACRE / 200, 200), 3 * _ACRE / 200)
    unlimited = _calculate(parcel, _ZONING)
    assert max(s.num_resulting_lots for s in unlimited.scenarios) == 6

    limited = _calculate(parcel, replace(_ZONING, max_density_units_per_acre=1))
    assert max(s.num_resulting_lots for s in limited.scenarios) == 3
    assert limited.max_theoretical_lots == 3


def test_a_parcel_too_small_for_two_homes_is_refused_with_the_reason():
    parcel = _parcel(box(0, 0, 1.9 * _ACRE / 200, 200), 1.9 * _ACRE / 200)
    result = _calculate(parcel, replace(_ZONING, max_density_units_per_acre=1))
    assert result.scenarios == []
    assert RiskCategory.ZONING_DENSITY_EXCEEDED in _reasons(result)
    assert "1 home per acre" in result.disqualifying_flags[0].message
    assert "1.90 acres" in result.disqualifying_flags[0].message


def test_a_flag_lot_with_no_land_behind_the_front_lot_is_skipped():
    boundary = Polygon([(0, 0), (120, 0), (120, 100), (60, 100), (60, 220), (0, 220)])
    zoning = replace(
        _ZONING,
        min_lot_width_ft=65,
        min_lot_depth_ft=130,
        allows_flag_lots=True,
        flag_lot_min_access_strip_ft=20,
    )
    result = _calculate(_parcel(boundary, 120), zoning)
    assert LotLayoutType.FLAG_LOT not in [s.lot_layout_type for s in result.scenarios]


def test_a_drawn_split_reports_which_piece_is_too_shallow():
    result = evaluate_manual_split(
        _parcel(box(0, 0, 100, 200), 100),
        [LineString([(-10, 80), (110, 80)])],
        replace(_ZONING, min_lot_depth_ft=100, requires_public_road_frontage=False),
    )
    by_position = sorted(result.lots, key=lambda lot: lot.geometry.centroid.y)
    assert [lot.meets_min_depth for lot in by_position] == [False, True]
    assert not result.all_lots_viable
    assert RiskCategory.ZONING_DEPTH_SHORTFALL in [f.category for f in result.flags]


def test_a_drawn_split_with_too_many_lots_for_the_density_fails():
    parcel = _parcel(box(0, 0, 400, 200), 400)
    cut = [LineString([(200, -10), (200, 210)])]
    assert evaluate_manual_split(parcel, cut, _ZONING).all_lots_viable

    result = evaluate_manual_split(parcel, cut, replace(_ZONING, max_density_units_per_acre=1))
    assert not result.all_lots_viable
    assert [f.category for f in result.flags] == [RiskCategory.ZONING_DENSITY_EXCEEDED]
