"""Tests for /v1/parse/* endpoints — no DB, no network."""

import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from shapely.geometry import shape

from app.api.app import app
from tests.fixtures.shapefiles import zipped_shapefile

client = TestClient(app)

_POLYGON = {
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

_FEATURE_COLLECTION = {
    "type": "FeatureCollection",
    "features": [{"type": "Feature", "geometry": _POLYGON, "properties": {}}],
}

_KML_BYTES = b"""<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
  <Document>
    <Placemark>
      <Polygon>
        <outerBoundaryIs>
          <LinearRing>
            <coordinates>
              -97.8800,29.9900,0
              -97.8793,29.9900,0
              -97.8793,29.9908,0
              -97.8800,29.9908,0
              -97.8800,29.9900,0
            </coordinates>
          </LinearRing>
        </outerBoundaryIs>
      </Polygon>
    </Placemark>
  </Document>
</kml>"""


def test_parse_geojson_bare_polygon():
    resp = client.post("/v1/parse/geojson", json=_POLYGON)
    assert resp.status_code == 200
    data = resp.json()
    assert data["polygon"]["type"] == "Polygon"
    assert len(data["edges"]) == 4
    assert data["area_sqft"] > 0
    assert data["area_acres"] > 0


def test_parse_geojson_feature_collection():
    resp = client.post("/v1/parse/geojson", json=_FEATURE_COLLECTION)
    assert resp.status_code == 200
    assert resp.json()["polygon"]["type"] == "Polygon"


def test_parse_geojson_edges_have_length():
    resp = client.post("/v1/parse/geojson", json=_POLYGON)
    edges = resp.json()["edges"]
    assert all(e["length_ft"] > 0 for e in edges)
    assert [e["index"] for e in edges] == [0, 1, 2, 3]


def test_parse_geojson_invalid_type_returns_400():
    resp = client.post("/v1/parse/geojson", json={"type": "Point", "coordinates": [-97.88, 29.99]})
    assert resp.status_code == 400


def test_parse_kml_valid():
    resp = client.post(
        "/v1/parse/kml",
        files={"file": ("parcel.kml", _KML_BYTES, "application/vnd.google-earth.kml+xml")},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["polygon"]["type"] == "Polygon"
    assert len(data["edges"]) > 0


def test_parse_kml_empty_file_returns_400():
    resp = client.post(
        "/v1/parse/kml",
        files={"file": ("empty.kml", b"", "application/vnd.google-earth.kml+xml")},
    )
    assert resp.status_code == 400


def _post_shapefile(data: bytes):
    return client.post(
        "/v1/parse/shapefile", files={"file": ("parcel.zip", data, "application/zip")}
    )


@pytest.mark.parametrize("crs", ["EPSG:4326", "EPSG:2278"])
def test_parse_shapefile_real_parcel_matches_geojson_upload(tmp_path, crs):
    raw = json.loads(Path("data/kyle_parcels/R110479.geojson").read_text())
    expected = client.post("/v1/parse/geojson", json=raw).json()
    resp = _post_shapefile(zipped_shapefile(tmp_path, shape(raw["geometry"]), crs=crs))
    assert resp.status_code == 200, resp.text
    assert resp.json()["area_sqft"] == pytest.approx(expected["area_sqft"], rel=1e-4)
    assert len(resp.json()["edges"]) == len(expected["edges"])


def test_parse_shapefile_not_a_zip_returns_400():
    resp = _post_shapefile(b"nope")
    assert resp.status_code == 400
    assert "not a zip" in resp.json()["detail"]


def test_parse_geojson_self_crossing_returns_400():
    bowtie = [[-97.88, 29.98], [-97.879, 29.981], [-97.879, 29.98], [-97.88, 29.981]]
    body = {"type": "Polygon", "coordinates": [[*bowtie, bowtie[0]]]}
    resp = client.post("/v1/parse/geojson", json=body)
    assert resp.status_code == 400
    assert "crosses itself" in resp.json()["detail"]


@pytest.mark.parametrize("coordinates", [[], [[[0, 0]]], [["a", "b"]], None])
def test_parse_geojson_malformed_coordinates_returns_400(coordinates):
    resp = client.post("/v1/parse/geojson", json={"type": "Polygon", "coordinates": coordinates})
    assert resp.status_code == 400


def test_health_endpoint():
    resp = client.get("/health")
    assert resp.status_code == 200
    assert resp.json()["status"] == "ok"
