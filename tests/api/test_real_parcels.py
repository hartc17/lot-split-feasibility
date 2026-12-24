"""Regression tests that push real Hays County parcels through the public API."""

import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from shapely.geometry import shape

from app.api.app import app

client = TestClient(app)

_PARCEL_FILES = sorted(Path("data/kyle_parcels").glob("*.geojson"))
_ZONING = {
    "district_code": "R-1-3",
    "min_lot_area_sqft": 5540,
    "min_lot_width_ft": 50,
    "setback_front_ft": 20,
    "setback_side_ft": 5,
    "setback_rear_ft": 10,
}


@pytest.mark.parametrize("allows_flag_lots", [False, True])
@pytest.mark.parametrize("path", _PARCEL_FILES, ids=lambda p: p.stem)
def test_feasibility_real_parcel_every_edge_returns_200(path, allows_flag_lots):
    parsed = client.post("/v1/parse/geojson", json=json.loads(path.read_text())).json()
    for edge in parsed["edges"]:
        resp = client.post(
            "/v1/feasibility",
            json={
                "geometry": parsed["polygon"],
                "frontage_edge_indices": [edge["index"]],
                "zoning": {**_ZONING, "allows_flag_lots": allows_flag_lots},
            },
        )
        assert resp.status_code == 200, f"edge {edge['index']}: {resp.text}"


def test_real_parcel_opposite_edges_of_near_rectangle_find_same_lot_counts():
    raw = json.loads(Path("data/kyle_parcels/R110479.geojson").read_text())
    parsed = client.post("/v1/parse/geojson", json=raw).json()
    assert len(shape(parsed["polygon"]).exterior.coords) == 5

    def lot_counts(edge_index):
        body = {
            "geometry": parsed["polygon"],
            "frontage_edge_indices": [edge_index],
            "zoning": _ZONING,
        }
        scenarios = client.post("/v1/feasibility", json=body).json()["scenarios"]
        return sorted(s["num_resulting_lots"] for s in scenarios)

    assert lot_counts(1) == lot_counts(3) == [2, 3, 4]


def test_feasibility_whole_boundary_as_frontage_returns_400():
    raw = json.loads(Path("data/kyle_parcels/R110479.geojson").read_text())
    parsed = client.post("/v1/parse/geojson", json=raw).json()
    body = {
        "geometry": parsed["polygon"],
        "frontage_edge_indices": [0, 1, 2, 3],
        "zoning": _ZONING,
    }
    assert client.post("/v1/feasibility", json=body).status_code == 400
