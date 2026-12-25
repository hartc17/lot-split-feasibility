"""Tests for POST /v1/parcels/lookup."""

from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient

from app.adapters.base import ParcelRecord
from app.adapters.parcel_lookup import ParcelLookup, ParcelLookupUnavailableError
from app.api.app import app

client = TestClient(app)
_FIND = "app.api.routes.parcels.find_parcel"
_POINT = {"lon": -78.6478, "lat": 35.7655}


def _record(geometry: dict) -> ParcelRecord:
    return ParcelRecord(
        apn="1703425523",
        geometry_geojson=geometry,
        address_normalized="1118 GREEN ST",
        zoning_code_raw=None,
        owner_name=None,
        assessed_land_value=None,
        assessed_improvement_value=None,
        last_sale_price=None,
        last_sale_date=None,
        existing_structures_count=0,
    )


def _square(west: float) -> list:
    south, size = 35.7654, 0.0004
    return [
        [
            [west, south],
            [west + size, south],
            [west + size, south + size],
            [west, south + size],
            [west, south],
        ]
    ]


def test_returns_the_parcel_ready_to_check():
    record = _record({"type": "Polygon", "coordinates": _square(-78.648)})
    with patch(_FIND, return_value=ParcelLookup("NC OneMap", record)):
        body = client.post("/v1/parcels/lookup", json=_POINT).json()
    assert body["covered"] is True
    parcel = body["parcel"]
    assert (parcel["parcel_id"], parcel["address"]) == ("1703425523", "1118 GREEN ST")
    assert parcel["source"] == "NC OneMap"
    assert len(parcel["edges"]) == 4
    assert parcel["area_sqft"] > 0


@pytest.mark.parametrize(("source", "covered"), [("NC OneMap", True), (None, False)])
def test_no_parcel_says_whether_the_area_is_covered(source: str | None, covered: bool):
    with patch(_FIND, return_value=ParcelLookup(source)):
        resp = client.post("/v1/parcels/lookup", json=_POINT)
    assert resp.status_code == 200
    assert resp.json() == {"covered": covered, "parcel": None}


def test_a_failed_lookup_is_not_reported_as_no_parcel():
    with patch(_FIND, side_effect=ParcelLookupUnavailableError):
        assert client.post("/v1/parcels/lookup", json=_POINT).status_code == 503


def test_a_parcel_in_several_pieces_is_refused():
    pieces = {"type": "MultiPolygon", "coordinates": [_square(-78.648), _square(-78.640)]}
    with patch(_FIND, return_value=ParcelLookup("NC OneMap", _record(pieces))):
        resp = client.post("/v1/parcels/lookup", json=_POINT)
    assert resp.status_code == 422
    assert "2 separate polygons" in resp.json()["detail"]


def test_works_without_a_database():
    with patch("app.adapters.parcel_lookup.get_engine", return_value=None):
        resp = client.post("/v1/parcels/lookup", json=_POINT)
    assert resp.json() == {"covered": False, "parcel": None}
