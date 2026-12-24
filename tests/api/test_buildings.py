"""Tests for POST /v1/buildings endpoint."""

from unittest.mock import patch

from fastapi.testclient import TestClient
from shapely.geometry import Polygon

from app.adapters.buildings import FootprintResult, FootprintSource
from app.api.app import app

client = TestClient(app)

_PARCEL_POLYGON = {
    "type": "Polygon",
    "coordinates": [
        [
            [-97.744, 30.267],
            [-97.743, 30.267],
            [-97.743, 30.268],
            [-97.744, 30.268],
            [-97.744, 30.267],
        ]
    ],
}

_FOOTPRINT = {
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


def test_buildings_endpoint_returns_footprints():
    mock_footprints = [
        Polygon(
            [(-97.7438, 30.2672), (-97.7432, 30.2672), (-97.7432, 30.2677), (-97.7438, 30.2677)]
        )
    ]
    with patch(
        "app.api.routes.buildings.fetch_footprints",
        return_value=FootprintResult(mock_footprints, FootprintSource.MICROSOFT),
    ):
        resp = client.post("/v1/buildings", json={"polygon": _PARCEL_POLYGON})
    assert resp.status_code == 200
    body = resp.json()
    assert body["data_gap"] is False
    assert len(body["footprints"]) == 1
    assert body["source"] == "microsoft_global_ml"
    assert body["footprints"][0]["type"] == "Polygon"


def test_buildings_endpoint_data_gap():
    with patch(
        "app.api.routes.buildings.fetch_footprints",
        return_value=FootprintResult([], FootprintSource.NONE),
    ):
        resp = client.post("/v1/buildings", json={"polygon": _PARCEL_POLYGON})
    assert resp.status_code == 200
    body = resp.json()
    assert body["data_gap"] is True
    assert body["footprints"] == []
    assert body["source"] == "none"


def test_buildings_endpoint_empty_result():
    with patch(
        "app.api.routes.buildings.fetch_footprints",
        return_value=FootprintResult([], FootprintSource.BOTH),
    ):
        resp = client.post("/v1/buildings", json={"polygon": _PARCEL_POLYGON})
    assert resp.status_code == 200
    body = resp.json()
    assert body["data_gap"] is False
    assert body["footprints"] == []
    assert body["source"] == "microsoft_global_ml_and_osm_overpass"


def test_buildings_endpoint_invalid_geometry_type():
    resp = client.post(
        "/v1/buildings", json={"polygon": {"type": "Point", "coordinates": [-97.74, 30.27]}}
    )
    assert resp.status_code == 422


def test_buildings_endpoint_missing_polygon():
    resp = client.post("/v1/buildings", json={})
    assert resp.status_code == 422


def test_buildings_endpoint_malformed_polygon():
    resp = client.post(
        "/v1/buildings",
        json={
            "polygon": {"type": "Polygon", "coordinates": [[[0, 0]]]}  # too few points
        },
    )
    # shape() will fail parsing this
    assert resp.status_code in (400, 422, 500)
