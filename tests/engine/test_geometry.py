from dataclasses import replace

import numpy as np
import pytest
from shapely.affinity import rotate
from shapely.geometry import LineString, Polygon

from app.engine.geometry import (
    buildable_area,
    has_buildable_envelope,
    interior_normal,
    measure_frontage_width,
)
from app.engine.types import StructureInput, ZoningRulesInput


@pytest.fixture
def rect_parcel():
    return Polygon([(0, 0), (80, 0), (80, 125), (0, 125)])


@pytest.fixture
def bottom_frontage():
    return LineString([(0, 0), (80, 0)])


@pytest.fixture
def base_zoning():
    return ZoningRulesInput(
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


def test_interior_normal_points_upward_for_bottom_frontage(rect_parcel, bottom_frontage):
    v = interior_normal(bottom_frontage, rect_parcel)
    assert abs(v[0]) < 0.01, "x-component should be ~0"
    assert v[1] > 0.99, "y-component should be ~1.0 (pointing inward)"


def test_interior_normal_is_unit_vector(rect_parcel, bottom_frontage):
    v = interior_normal(bottom_frontage, rect_parcel)
    assert abs(np.linalg.norm(v) - 1.0) < 1e-9


def test_measure_frontage_width_full_lot(bottom_frontage):
    lot = Polygon([(0, 0), (40, 0), (40, 125), (0, 125)])
    p1, p2 = np.array(bottom_frontage.coords[0]), np.array(bottom_frontage.coords[-1])
    u = (p2 - p1) / np.linalg.norm(p2 - p1)
    width = measure_frontage_width(lot, u)
    assert abs(width - 40.0) < 0.1


_INWARD = np.array([0.0, 1.0])
_ROAD = LineString([(0, 0), (40, 0)])
_LOT = Polygon([(0, 0), (40, 0), (40, 125), (0, 125)])


def test_buildable_area_uses_a_different_setback_on_each_side(base_zoning):
    zoning = replace(base_zoning, setback_front_ft=25, setback_side_ft=7.5, setback_rear_ft=15)
    area = buildable_area(_LOT, zoning, _ROAD, _INWARD)
    assert area.bounds == pytest.approx((7.5, 25, 32.5, 110))


def test_buildable_area_rotated_lot_keeps_same_size(base_zoning):
    expected = buildable_area(_LOT, base_zoning, _ROAD, _INWARD).area
    lot, road = (rotate(g, 37, origin=(0, 0)) for g in (_LOT, _ROAD))
    angle = np.radians(37)
    inward = np.array([-np.sin(angle), np.cos(angle)])
    assert buildable_area(lot, base_zoning, road, inward).area == pytest.approx(expected)


def test_has_buildable_envelope_sufficient_lot(base_zoning):
    area = buildable_area(_LOT, base_zoning, _ROAD, _INWARD)
    assert has_buildable_envelope(_LOT, area, []) is True


def test_has_buildable_envelope_shallow_lot_lost_to_front_and_rear_setbacks(base_zoning):
    # 45 ft deep: 20 ft front + 20 ft rear leave a 5 ft ribbon, though 5 ft all round would fit.
    lot = Polygon([(0, 0), (60, 0), (60, 45), (0, 45)])
    area = buildable_area(lot, base_zoning, LineString([(0, 0), (60, 0)]), _INWARD)
    assert has_buildable_envelope(lot, area, []) is False


def test_has_buildable_envelope_lot_keeping_its_house_needs_no_second_site(base_zoning):
    house = StructureInput(footprint=Polygon([(8, 20), (32, 20), (32, 60), (8, 60)]))
    assert has_buildable_envelope(_LOT, Polygon(), [house]) is True


def test_has_buildable_envelope_shed_does_not_count_as_house(base_zoning):
    shed = StructureInput(footprint=Polygon([(8, 20), (18, 20), (18, 30), (8, 30)]))
    assert has_buildable_envelope(_LOT, Polygon(), [shed]) is False
