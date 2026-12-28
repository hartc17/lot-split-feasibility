"""Tests for engine input builders."""

from math import cos, pi, sin

import numpy as np
import pytest
from shapely.geometry import LineString, Point, Polygon

from app.engine.inputs import (
    build_parcel_geometry_input,
    build_zoning_rules_input,
    extract_roads,
)
from app.engine.types import ParcelGeometryInput, ZoningRulesInput
from app.parsers.geojson import parse_geojson

_POLYGON_4326 = {
    "type": "Polygon",
    "coordinates": [
        [
            [-97.88000, 29.99000],
            [-97.87934, 29.99000],
            [-97.87934, 29.99057],
            [-97.88000, 29.99057],
            [-97.88000, 29.99000],
        ]
    ],
}

_ZONING_DICT = {
    "district_code": "R-1-2",
    "min_lot_area_sqft": 6825,
    "min_lot_width_ft": 65,
    "setback_front_ft": 25,
    "setback_side_ft": 8,
    "setback_rear_ft": 15,
    "minor_subdivision_threshold": 4,
}


# --- extract_roads ---

_LOT = Polygon([(0, 0), (100, 0), (100, 125), (0, 125)])


def _coords(roads: list[LineString]) -> list[list[tuple[float, float]]]:
    return [list(road.coords) for road in roads]


def test_one_edge_is_one_road():
    assert _coords(extract_roads(_LOT, [1])) == [[(100, 0), (100, 125)]]


@pytest.mark.parametrize("index", [4, 99, -1])
def test_an_edge_that_does_not_exist_is_refused(index: int):
    with pytest.raises(ValueError, match="out of range"):
        extract_roads(_LOT, [0, index])


def test_the_whole_boundary_cannot_be_road():
    with pytest.raises(ValueError, match="entire parcel boundary"):
        extract_roads(_LOT, [0, 1, 2, 3])


def test_edges_that_continue_are_one_road_even_through_the_ring_start():
    lot = Polygon([(100, 0), (200, 0), (200, 120), (0, 120), (0, 0)])
    assert _coords(extract_roads(lot, [0, 4])) == [[(0, 0), (100, 0), (200, 0)]]


def test_a_sliver_left_out_between_two_edges_is_filled():
    lot = Polygon([(0, 0), (50, 0), (54, 0), (100, 0), (100, 125), (0, 125)])
    assert _coords(extract_roads(lot, [0, 2])) == [[(0, 0), (50, 0), (54, 0), (100, 0)]]


def test_an_edge_left_out_of_a_straight_road_is_filled():
    lot = Polygon([(0, 0), (40, 0), (110, 1), (150, 0), (150, 125), (0, 125)])
    (road,) = extract_roads(lot, [0, 2])
    assert round(road.length) == 150


def test_a_straight_side_between_two_short_road_edges_is_not_filled():
    lot = Polygon([(0, 0), (2, 0), (2, 100), (0, 100)])
    assert len(extract_roads(lot, [0, 2])) == 2


def test_the_rest_of_a_round_lot_is_not_road():
    lot = Point(0, 0).buffer(200)
    (road,) = extract_roads(lot, [0])
    assert road.length < 50


def test_opposite_sides_are_two_roads_without_the_side_between_them():
    assert _coords(extract_roads(_LOT, [0, 2])) == [[(0, 0), (100, 0)], [(100, 125), (0, 125)]]


def test_a_street_corner_starts_another_road_and_the_longest_comes_first():
    assert _coords(extract_roads(_LOT, [0, 1])) == [[(100, 0), (100, 125)], [(0, 0), (100, 0)]]


def test_a_rounded_street_corner_is_still_a_corner():
    corner = [(100 - 20 + 20 * sin(t), 20 - 20 * cos(t)) for t in np.linspace(0, pi / 2, 9)]
    lot = Polygon([(0, 0), *corner, (100, 125), (0, 125)])
    roads = extract_roads(lot, list(range(10)))
    assert [round(road.length) for road in roads] == [121, 96]


def test_a_cul_de_sac_is_one_road():
    bulb = [(50 * cos(t), 50 * sin(t)) for t in np.linspace(pi, 0, 25)]
    lot = Polygon([*bulb, (150, 0), (150, 200), (-150, 200), (-150, 0)])
    assert len(extract_roads(lot, list(range(24)))) == 1


# --- build_parcel_geometry_input ---


def test_build_parcel_geometry_input_returns_correct_type():
    poly_4326 = parse_geojson(_POLYGON_4326)
    result = build_parcel_geometry_input(poly_4326, frontage_edge_indices=[0])
    assert isinstance(result, ParcelGeometryInput)
    assert isinstance(result.boundary, Polygon)
    assert isinstance(result.frontage_edge, LineString)


def test_build_parcel_geometry_input_projected_to_feet():
    """Boundary polygon should be in feet — area roughly 43,560 for a ~1-acre parcel."""
    poly_4326 = parse_geojson(_POLYGON_4326)
    result = build_parcel_geometry_input(poly_4326, frontage_edge_indices=[0])
    area_sqft = result.boundary.area
    assert 40_000 < area_sqft < 48_000, f"Expected ~43,560 sqft, got {area_sqft:.0f}"


def test_build_parcel_geometry_input_invalid_edge_raises():
    poly_4326 = parse_geojson(_POLYGON_4326)
    with pytest.raises(ValueError, match="out of range"):
        build_parcel_geometry_input(poly_4326, frontage_edge_indices=[99])


def test_build_parcel_geometry_input_keeps_the_second_street_of_a_corner_lot():
    parcel = build_parcel_geometry_input(parse_geojson(_POLYGON_4326), frontage_edge_indices=[0, 1])
    assert len(parcel.other_roads) == 1
    assert parcel.frontage_edge.length >= parcel.other_roads[0].length


def test_build_parcel_geometry_input_passes_district_code():
    poly_4326 = parse_geojson(_POLYGON_4326)
    result = build_parcel_geometry_input(poly_4326, [0], zoning_district_code="R-1-2")
    assert result.zoning_district_code == "R-1-2"


# --- build_zoning_rules_input ---


def test_build_zoning_rules_input_returns_correct_type():
    result = build_zoning_rules_input(_ZONING_DICT)
    assert isinstance(result, ZoningRulesInput)


def test_build_zoning_rules_input_keeps_fractional_setback():
    result = build_zoning_rules_input({**_ZONING_DICT, "setback_side_ft": 7.5})
    assert result.setback_side_ft == 7.5


def test_build_zoning_rules_input_missing_field_raises():
    bad = {k: v for k, v in _ZONING_DICT.items() if k != "min_lot_area_sqft"}
    with pytest.raises(ValueError, match="Missing required"):
        build_zoning_rules_input(bad)


def test_build_zoning_rules_input_zero_value_raises():
    bad = {**_ZONING_DICT, "min_lot_width_ft": 0}
    with pytest.raises(ValueError, match="must be positive"):
        build_zoning_rules_input(bad)


def test_build_zoning_rules_input_defaults():
    result = build_zoning_rules_input(_ZONING_DICT)
    assert result.requires_public_road_frontage is True
    assert result.allows_flag_lots is False


def test_build_zoning_rules_input_negative_setback_raises():
    with pytest.raises(ValueError, match="must not be negative"):
        build_zoning_rules_input({**_ZONING_DICT, "setback_side_ft": -1})
