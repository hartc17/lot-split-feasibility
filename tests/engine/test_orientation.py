"""The engine must give the same answer for a parcel wherever it sits and whichever way it faces."""

import pytest
from shapely import affinity
from shapely.geometry import LineString, Polygon
from shapely.ops import unary_union

from app.engine.calculator import calculate_subdivision_scenarios
from app.engine.types import (
    LotLayoutType,
    ParcelGeometryInput,
    RiskCategory,
    StructureInput,
    ZoningRulesInput,
)

# Real parcels arrive in UTM feet, millions of units from the origin.
_UTM_OFFSET = (2_000_000.0, 10_900_000.0)
_ANGLES = [0, 30, 45, 90, 135, 180, 225, 270, 315]


def _zoning(**overrides) -> ZoningRulesInput:
    values = dict(
        min_lot_area_sqft=5540,
        min_lot_width_ft=50,
        setback_front_ft=20,
        setback_side_ft=5,
        setback_rear_ft=10,
        requires_public_road_frontage=True,
        allows_flag_lots=False,
        minor_subdivision_threshold=4,
    )
    return ZoningRulesInput(**{**values, **overrides})


def _place(geometry, angle: float):
    return affinity.translate(affinity.rotate(geometry, angle, origin=(0, 0)), *_UTM_OFFSET)


def _run(width, depth, angle, zoning, houses=(), reverse_ring=False):
    ring = [(0, 0), (width, 0), (width, depth), (0, depth)]
    frontage = [(0, 0), (width, 0)]
    if reverse_ring:
        ring, frontage = ring[::-1], frontage[::-1]
    parcel = ParcelGeometryInput(
        boundary=_place(Polygon(ring), angle),
        frontage_edge=_place(LineString(frontage), angle),
        zoning_district_code="R-1-3",
    )
    structures = [StructureInput(footprint=_place(h, angle)) for h in houses]
    return parcel, calculate_subdivision_scenarios(parcel, zoning, [], structures)


def _house(x0, y0, x1, y1) -> Polygon:
    return Polygon([(x0, y0), (x1, y0), (x1, y1), (x0, y1)])


@pytest.mark.parametrize("reverse_ring", [False, True])
@pytest.mark.parametrize("angle", _ANGLES)
def test_strip_split_any_orientation_finds_same_lot_counts(angle, reverse_ring):
    _, result = _run(200, 120, angle, _zoning(), reverse_ring=reverse_ring)
    assert sorted(s.num_resulting_lots for s in result.scenarios) == [2, 3, 4]


@pytest.mark.parametrize("angle", _ANGLES)
def test_flag_lot_any_orientation_is_found(angle):
    _, result = _run(
        80, 250, angle, _zoning(allows_flag_lots=True, flag_lot_min_access_strip_ft=20)
    )
    assert [s.lot_layout_type for s in result.scenarios] == [LotLayoutType.FLAG_LOT]


@pytest.mark.parametrize("angle", _ANGLES)
def test_resulting_lots_any_orientation_tile_the_original_parcel(angle):
    parcel, result = _run(200, 120, angle, _zoning())
    for scenario in result.scenarios:
        lots = [lot.geometry for lot in scenario.resulting_lots]
        assert sum(lot.area for lot in lots) == pytest.approx(parcel.boundary.area, rel=1e-6)
        assert unary_union(lots).symmetric_difference(parcel.boundary).area < 1.0


@pytest.mark.parametrize("angle", _ANGLES)
def test_house_on_midline_any_orientation_is_never_bisected(angle):
    house = _house(80, 40, 120, 80)
    _, result = _run(200, 120, angle, _zoning(), houses=[house])
    placed = _place(house, angle)
    assert result.scenarios
    for scenario in result.scenarios:
        for lot in scenario.resulting_lots:
            overlap = lot.geometry.intersection(placed).area
            assert overlap < 1.0 or overlap == pytest.approx(placed.area, rel=1e-3)


@pytest.mark.parametrize("angle", _ANGLES)
def test_house_blocking_every_split_any_orientation_flags_conflict(angle):
    _, result = _run(120, 120, angle, _zoning(), houses=[_house(20, 40, 100, 80)])
    assert result.scenarios == []
    assert [f.category for f in result.disqualifying_flags] == [
        RiskCategory.EXISTING_STRUCTURE_CONFLICT
    ]


def test_off_center_house_moves_split_line_instead_of_failing():
    _, result = _run(130, 120, 0, _zoning(), houses=[_house(10, 40, 68, 80)])
    assert [s.lot_layout_type for s in result.scenarios] == [LotLayoutType.UNEVEN_SPLIT]
    widths = [lot.frontage_ft for lot in result.scenarios[0].resulting_lots]
    assert widths[0] >= 72
    assert min(widths) >= 50


def test_narrow_parcel_with_house_can_still_use_flag_lot():
    zoning = _zoning(allows_flag_lots=True, flag_lot_min_access_strip_ft=20)
    _, result = _run(80, 250, 0, zoning, houses=[_house(25, 25, 65, 65)])
    assert [s.lot_layout_type for s in result.scenarios] == [LotLayoutType.FLAG_LOT]


def test_flag_lot_access_strip_narrowed_by_parcel_shape_is_rejected():
    # The parcel pinches to 50 ft at y=100, so no 20 ft strip fits beside a 60 ft front lot.
    parcel = ParcelGeometryInput(
        boundary=Polygon([(0, 0), (80, 0), (65, 100), (80, 250), (0, 250), (15, 100)]),
        frontage_edge=LineString([(0, 0), (80, 0)]),
        zoning_district_code="R-1-3",
    )
    zoning = _zoning(allows_flag_lots=True, flag_lot_min_access_strip_ft=20)
    result = calculate_subdivision_scenarios(parcel, zoning, [], [])
    assert result.scenarios == []
