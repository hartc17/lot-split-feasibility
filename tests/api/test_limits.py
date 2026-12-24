"""The app accepts anyone's upload, so oversized requests must fail fast."""

import math

import pytest
from fastapi.testclient import TestClient

from app.api.app import app
from app.api.limits import MAX_REQUEST_BYTES

client = TestClient(app)


def _square(size_deg: float) -> dict:
    west, south = -97.88, 29.99
    east, north = west + size_deg, south + size_deg
    ring = [[west, south], [east, south], [east, north], [west, north], [west, south]]
    return {"type": "Polygon", "coordinates": [ring]}


def test_request_over_size_limit_returns_413():
    resp = client.post("/v1/parse/kml", files={"file": ("a.kml", b" " * MAX_REQUEST_BYTES)})
    assert resp.status_code == 413
    assert "too large" in resp.json()["detail"]


def test_request_without_declared_size_returns_411():
    resp = client.post("/v1/parse/geojson", content=iter([b"{}"]))
    assert resp.status_code == 411


def test_buildings_country_sized_area_is_rejected_before_any_download(mocker):
    fetch = mocker.patch("app.api.routes.buildings.fetch_footprints")
    resp = client.post("/v1/buildings", json={"polygon": _square(10)})
    assert resp.status_code == 400
    fetch.assert_not_called()


@pytest.mark.parametrize("points", [1_001, 20_000])
def test_parse_boundary_with_too_many_points_returns_400(points):
    ring = [
        [-97.88 + 0.001 * math.cos(a), 29.99 + 0.001 * math.sin(a)]
        for a in (2 * math.pi * i / points for i in range(points))
    ]
    resp = client.post(
        "/v1/parse/geojson", json={"type": "Polygon", "coordinates": [[*ring, ring[0]]]}
    )
    assert resp.status_code == 400
    assert "points" in resp.json()["detail"]
