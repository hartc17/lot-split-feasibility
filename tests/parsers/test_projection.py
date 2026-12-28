"""Tests for coordinate projection utilities."""

import pytest
from pyproj import Geod
from shapely.geometry import LineString, Polygon, box

from app.parsers.geojson import parse_geojson
from app.parsers.projection import project_to_feet

# ~1-acre polygon near Kyle TX (same as normalizer test fixture)
_ACRE_POLYGON_4326 = {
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

# Small polygon near Austin TX
_SMALL_POLYGON_4326 = {
    "type": "Polygon",
    "coordinates": [
        [
            [-97.8800, 29.9900],
            [-97.8793, 29.9900],
            [-97.8793, 29.9908],
            [-97.8800, 29.9908],
            [-97.8800, 29.9900],
        ]
    ],
}


def test_project_to_feet_returns_polygon():
    poly_4326 = parse_geojson(_SMALL_POLYGON_4326)
    poly_ft = project_to_feet(poly_4326)
    assert isinstance(poly_ft, Polygon)
    assert poly_ft.is_valid


def test_project_to_feet_area_within_2pct_of_geodetic():
    """Projected area in sqft should be within 2% of geodetic area."""
    from pyproj import Geod

    _GEOD = Geod(ellps="WGS84")
    _SQM_TO_SQFT = 10.7639104167

    poly_4326 = parse_geojson(_ACRE_POLYGON_4326)
    geodetic_area_sqft = abs(_GEOD.geometry_area_perimeter(poly_4326)[0]) * _SQM_TO_SQFT

    poly_ft = project_to_feet(poly_4326)
    projected_area_sqft = poly_ft.area

    ratio = projected_area_sqft / geodetic_area_sqft
    assert 0.98 <= ratio <= 1.02, (
        f"Projected area {projected_area_sqft:.0f} sqft vs geodetic {geodetic_area_sqft:.0f} sqft "
        f"(ratio {ratio:.4f})"
    )


def test_project_preserves_rough_shape():
    poly_4326 = parse_geojson(_SMALL_POLYGON_4326)
    poly_ft = project_to_feet(poly_4326)
    # projected polygon should have same number of exterior coords
    assert len(poly_ft.exterior.coords) == len(poly_4326.exterior.coords)


@pytest.mark.parametrize("lon", [-97.88, -78.64, -99.0, -122.42, -74.0])
def test_a_lot_measures_what_it_does_on_the_ground(lon: float):
    """A lot platted at exactly the zoning minimum must not come out a hair short."""
    geod, feet = Geod(ellps="WGS84"), 0.3048
    south_west = (lon, 35.0)
    south_east = geod.fwd(*south_west, 90, 100 * feet)[:2]
    north_east = geod.fwd(*south_east, 0, 120 * feet)[:2]
    north_west = geod.fwd(*south_west, 0, 120 * feet)[:2]
    lot = project_to_feet(Polygon([south_west, south_east, north_east, north_west]))
    front = LineString(lot.exterior.coords[:2]).length
    assert front == pytest.approx(100, abs=0.005)
    assert lot.area == pytest.approx(12_000, abs=1)


@pytest.mark.parametrize(
    ("lon", "lat"),
    [
        (-97.88, 29.98),
        (-96.0005, 30.0),
        (-99.0, 30.0),
        (-80.2, 25.8),
        (-122.3, 47.6),
        (-149.9, 61.2),
    ],
    ids=["kyle", "zone_edge", "zone_center", "miami", "seattle", "anchorage"],
)
def test_project_to_feet_area_is_close_to_true_ground_area(lon, lat):
    parcel = box(lon, lat, lon + 0.0006, lat + 0.0006)
    square_meters = abs(Geod(ellps="WGS84").geometry_area_perimeter(parcel)[0])
    true_sqft = square_meters * 3.28084**2
    assert project_to_feet(parcel).area == pytest.approx(true_sqft, rel=0.0001)
