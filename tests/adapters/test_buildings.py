"""Tests for the buildings adapter (HTTP fetch mocked, geometry logic real)."""

import gzip
import json
from unittest.mock import MagicMock, patch

from shapely.geometry import Polygon

from app.adapters.buildings import _parse_microsoft_tile, fetch_footprints

# Small parcel in Austin, TX (WGS84)
_PARCEL = Polygon(
    [
        (-97.744, 30.267),
        (-97.743, 30.267),
        (-97.743, 30.268),
        (-97.744, 30.268),
    ]
)

# A building footprint inside the parcel
_FOOTPRINT_INSIDE = {
    "type": "Polygon",
    "coordinates": [
        [
            [-97.7438, 30.2672],
            [-97.7432, 30.2672],
            [-97.7432, 30.2677],
            [-97.7438, 30.2677],
            [-97.7438, 30.2672],
        ]
    ],
}

# A building footprint entirely outside the parcel
_FOOTPRINT_OUTSIDE = {
    "type": "Polygon",
    "coordinates": [
        [
            [-97.750, 30.270],
            [-97.749, 30.270],
            [-97.749, 30.271],
            [-97.750, 30.271],
            [-97.750, 30.270],
        ]
    ],
}


def _make_tile(*footprints) -> bytes:
    """Build a gzip-compressed geojsonl tile with the given footprint dicts."""
    lines = [json.dumps({"type": "Feature", "geometry": fp, "properties": {}}) for fp in footprints]
    raw = "\n".join(lines).encode("utf-8")
    return gzip.compress(raw)


def test_parse_microsoft_tile_returns_footprints_inside_parcel():
    tile = _make_tile(_FOOTPRINT_INSIDE, _FOOTPRINT_OUTSIDE)
    results = _parse_microsoft_tile(tile, _PARCEL)
    assert len(results) == 1
    assert all(isinstance(fp, Polygon) for fp in results)


def test_parse_microsoft_tile_empty_tile_returns_empty():
    tile = gzip.compress(b"")
    results = _parse_microsoft_tile(tile, _PARCEL)
    assert results == []


def test_parse_microsoft_tile_bad_gzip_returns_empty():
    results = _parse_microsoft_tile(b"not gzip", _PARCEL)
    assert results == []


def test_parse_microsoft_tile_skips_non_polygon_geometry():
    point_feature = json.dumps(
        {
            "type": "Feature",
            "geometry": {"type": "Point", "coordinates": [-97.7435, 30.2673]},
            "properties": {},
        }
    )
    tile = gzip.compress(point_feature.encode())
    results = _parse_microsoft_tile(tile, _PARCEL)
    assert results == []


def test_fetch_footprints_microsoft_success():
    tile = _make_tile(_FOOTPRINT_INSIDE)

    mock_resp = MagicMock()
    mock_resp.status_code = 200
    mock_resp.content = tile

    # Clear any cached tiles from previous tests
    from app.adapters.buildings import _fetch_microsoft_tile

    _fetch_microsoft_tile.cache_clear()

    with patch("app.adapters.buildings.requests.get", return_value=mock_resp):
        footprints, data_gap = fetch_footprints(_PARCEL)

    assert data_gap is False
    assert len(footprints) >= 1
    assert all(isinstance(fp, Polygon) for fp in footprints)


def test_fetch_footprints_microsoft_http_error_falls_back_to_overpass():
    from app.adapters.buildings import _fetch_microsoft_tile

    _fetch_microsoft_tile.cache_clear()

    mock_bad = MagicMock()
    mock_bad.status_code = 404

    overpass_response = {
        "elements": [
            {
                "type": "way",
                "geometry": [
                    {"lon": -97.7438, "lat": 30.2672},
                    {"lon": -97.7432, "lat": 30.2672},
                    {"lon": -97.7432, "lat": 30.2677},
                    {"lon": -97.7438, "lat": 30.2677},
                    {"lon": -97.7438, "lat": 30.2672},
                ],
            }
        ]
    }
    mock_overpass = MagicMock()
    mock_overpass.status_code = 200
    mock_overpass.json.return_value = overpass_response

    with (
        patch("app.adapters.buildings.requests.get", return_value=mock_bad),
        patch("app.adapters.buildings.requests.post", return_value=mock_overpass),
    ):
        footprints, data_gap = fetch_footprints(_PARCEL)

    assert data_gap is False
    assert len(footprints) >= 1


def test_fetch_footprints_both_sources_fail_returns_data_gap():
    from app.adapters.buildings import _fetch_microsoft_tile

    _fetch_microsoft_tile.cache_clear()

    mock_bad = MagicMock()
    mock_bad.status_code = 500

    mock_overpass_bad = MagicMock()
    mock_overpass_bad.status_code = 500

    with (
        patch("app.adapters.buildings.requests.get", return_value=mock_bad),
        patch("app.adapters.buildings.requests.post", return_value=mock_overpass_bad),
    ):
        footprints, data_gap = fetch_footprints(_PARCEL)

    assert data_gap is True
    assert footprints == []


def test_fetch_footprints_microsoft_network_error_falls_back():
    from app.adapters.buildings import _fetch_microsoft_tile

    _fetch_microsoft_tile.cache_clear()

    overpass_response = {"elements": []}
    mock_overpass = MagicMock()
    mock_overpass.status_code = 200
    mock_overpass.json.return_value = overpass_response

    with (
        patch("app.adapters.buildings.requests.get", side_effect=ConnectionError("timeout")),
        patch("app.adapters.buildings.requests.post", return_value=mock_overpass),
    ):
        footprints, data_gap = fetch_footprints(_PARCEL)

    assert data_gap is False
    assert footprints == []  # Overpass returned no buildings
