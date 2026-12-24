"""Tests for the shared rule on what counts as one usable parcel polygon."""

import pytest
from shapely.geometry import GeometryCollection, MultiPolygon, Point, Polygon, box

from app.parsers.parcel_polygon import single_parcel

_PARCEL = box(-97.8800, 29.9900, -97.8793, 29.9908)
_NEIGHBOR = box(-97.8790, 29.9900, -97.8785, 29.9908)


def test_single_parcel_ignores_non_polygons():
    assert single_parcel([Point(-97.88, 29.99), _PARCEL]).equals(_PARCEL)


def test_single_parcel_one_part_multipolygon_is_accepted():
    assert single_parcel([MultiPolygon([_PARCEL])]).equals(_PARCEL)


def test_single_parcel_nested_collection_is_searched():
    nested = GeometryCollection([Point(0, 0), GeometryCollection([_PARCEL])])
    assert single_parcel([nested]).equals(_PARCEL)


def test_single_parcel_height_values_are_dropped():
    with_height = Polygon([(x, y, 210.0) for x, y in _PARCEL.exterior.coords])
    assert not single_parcel([with_height]).has_z


@pytest.mark.parametrize(
    "geometries",
    [[_PARCEL, _NEIGHBOR], [MultiPolygon([_PARCEL, _NEIGHBOR])]],
    ids=["two_features", "two_parts"],
)
def test_single_parcel_several_polygons_raises(geometries):
    with pytest.raises(ValueError, match="2 separate polygons"):
        single_parcel(geometries)


def test_single_parcel_no_polygon_raises():
    with pytest.raises(ValueError, match="No polygon"):
        single_parcel([Point(-97.88, 29.99)])


def test_single_parcel_self_crossing_raises():
    bowtie = Polygon([(-97.88, 29.98), (-97.879, 29.981), (-97.879, 29.98), (-97.88, 29.981)])
    with pytest.raises(ValueError, match="crosses itself"):
        single_parcel([bowtie])


def test_single_parcel_projected_coordinates_raises():
    with pytest.raises(ValueError, match="longitude and latitude"):
        single_parcel([box(2_300_000, 13_900_000, 2_300_200, 13_900_200)])


def test_single_parcel_too_wide_to_be_a_parcel_raises():
    with pytest.raises(ValueError, match="too large"):
        single_parcel([box(-98.5, 29.5, -97.5, 30.5)])
