"""Tests for POST /v1/geocode."""

from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient

from app.adapters.geocoder import AddressMatch, GeocoderUnavailableError
from app.api.app import app

client = TestClient(app)
_FIND = "app.api.routes.geocode.find_address"


def test_returns_matches():
    with patch(_FIND, return_value=[AddressMatch("1 MAIN ST", -78.6, 35.7)]) as find:
        resp = client.post("/v1/geocode", json={"address": "  1 Main St "})
    assert resp.status_code == 200
    assert resp.json() == {"matches": [{"label": "1 MAIN ST", "lon": -78.6, "lat": 35.7}]}
    find.assert_called_once_with("1 Main St")


def test_says_so_when_the_geocoder_is_down():
    with patch(_FIND, side_effect=GeocoderUnavailableError):
        resp = client.post("/v1/geocode", json={"address": "1 Main St"})
    assert resp.status_code == 503


@pytest.mark.parametrize("address", ["", "   ", "x" * 201])
def test_refuses_an_empty_or_very_long_address(address: str):
    with patch(_FIND) as find:
        resp = client.post("/v1/geocode", json={"address": address})
    assert resp.status_code == 422
    find.assert_not_called()
