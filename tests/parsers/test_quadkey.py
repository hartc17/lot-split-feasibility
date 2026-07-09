"""Tests for the quadkey utility (pure math, no I/O)."""

from app.parsers.quadkey import (
    bbox_to_quadkeys,
    lat_lon_to_quadkey,
    quadkey_to_tile_bbox,
)

# Known quadkey for Austin, TX (30.2672, -97.7431) at zoom 9
# tile_x = floor(((-97.7431 + 180) / 360) * 512) = floor(0.2284 * 512) = floor(116.9) = 116
# tile_y = floor(Mercator(30.2672) * 512) = approximately 211
_AUSTIN_LON, _AUSTIN_LAT = -97.7431, 30.2672
_AUSTIN_ZOOM9 = lat_lon_to_quadkey(_AUSTIN_LAT, _AUSTIN_LON, 9)


def test_lat_lon_to_quadkey_length():
    qk = lat_lon_to_quadkey(30.0, -90.0, 9)
    assert len(qk) == 9


def test_lat_lon_to_quadkey_digits_only():
    qk = lat_lon_to_quadkey(30.0, -90.0, 9)
    assert all(c in "0123" for c in qk)


def test_lat_lon_to_quadkey_austin_deterministic():
    qk1 = lat_lon_to_quadkey(_AUSTIN_LAT, _AUSTIN_LON, 9)
    qk2 = lat_lon_to_quadkey(_AUSTIN_LAT, _AUSTIN_LON, 9)
    assert qk1 == qk2


def test_lat_lon_to_quadkey_different_locations_differ():
    nyc = lat_lon_to_quadkey(40.7128, -74.0060, 9)
    austin = lat_lon_to_quadkey(_AUSTIN_LAT, _AUSTIN_LON, 9)
    la = lat_lon_to_quadkey(34.0522, -118.2437, 9)
    assert len({nyc, austin, la}) == 3


def test_lat_lon_to_quadkey_zoom_12_length():
    qk = lat_lon_to_quadkey(30.0, -90.0, 12)
    assert len(qk) == 12


def test_quadkey_to_tile_bbox_contains_source_point():
    qk = lat_lon_to_quadkey(_AUSTIN_LAT, _AUSTIN_LON, 9)
    min_lon, min_lat, max_lon, max_lat = quadkey_to_tile_bbox(qk)
    assert min_lon <= _AUSTIN_LON <= max_lon
    assert min_lat <= _AUSTIN_LAT <= max_lat


def test_quadkey_to_tile_bbox_lon_range_is_sane():
    qk = lat_lon_to_quadkey(30.0, -90.0, 9)
    min_lon, min_lat, max_lon, max_lat = quadkey_to_tile_bbox(qk)
    assert -180 <= min_lon < max_lon <= 180
    assert -90 <= min_lat < max_lat <= 90


def test_quadkey_to_tile_bbox_roundtrip():
    lat, lon = 40.7128, -74.0060
    qk = lat_lon_to_quadkey(lat, lon, 9)
    min_lon, min_lat, max_lon, max_lat = quadkey_to_tile_bbox(qk)
    assert min_lon <= lon <= max_lon
    assert min_lat <= lat <= max_lat


def test_bbox_to_quadkeys_single_tile_for_small_parcel():
    # A small parcel (1 acre-ish) should fit in one zoom-9 tile
    center_lon, center_lat = -97.7431, 30.2672
    delta = 0.001  # ~100m
    keys = bbox_to_quadkeys(
        center_lon - delta,
        center_lat - delta,
        center_lon + delta,
        center_lat + delta,
        zoom=9,
    )
    assert len(keys) == 1
    assert len(keys[0]) == 9


def test_bbox_to_quadkeys_spans_boundary():
    # A bbox that spans a tile boundary returns multiple tiles
    qk = lat_lon_to_quadkey(30.0, -97.0, 9)
    min_lon, min_lat, max_lon, max_lat = quadkey_to_tile_bbox(qk)
    mid_lon = (min_lon + max_lon) / 2
    mid_lat = (min_lat + max_lat) / 2
    # Straddle the right boundary
    keys = bbox_to_quadkeys(mid_lon - 0.01, mid_lat - 0.01, max_lon + 0.01, mid_lat + 0.01, 9)
    assert len(keys) == 2


def test_bbox_to_quadkeys_contains_point_quadkey():
    keys = bbox_to_quadkeys(
        _AUSTIN_LON - 0.001,
        _AUSTIN_LAT - 0.001,
        _AUSTIN_LON + 0.001,
        _AUSTIN_LAT + 0.001,
        zoom=9,
    )
    assert _AUSTIN_ZOOM9 in keys
