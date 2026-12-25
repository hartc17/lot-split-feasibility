"""Tests for the Census geocoder adapter (HTTP mocked)."""

from unittest.mock import MagicMock

import pytest
import requests

from app.adapters import geocoder
from app.adapters.geocoder import AddressMatch, GeocoderUnavailableError, find_address

_MATCH = {
    "matchedAddress": "1208 GREEN ST, RALEIGH, NC, 27603",
    "coordinates": {"x": -78.6481, "y": 35.7635},
}


def _answer(monkeypatch: pytest.MonkeyPatch, body: dict) -> MagicMock:
    get = MagicMock(return_value=MagicMock(json=MagicMock(return_value=body)))
    monkeypatch.setattr(geocoder.requests, "get", get)
    return get


def test_returns_matches_with_x_as_longitude(monkeypatch: pytest.MonkeyPatch):
    get = _answer(monkeypatch, {"result": {"addressMatches": [_MATCH]}})
    assert find_address("1208 Green St, Raleigh") == [
        AddressMatch("1208 GREEN ST, RALEIGH, NC, 27603", lon=-78.6481, lat=35.7635)
    ]
    assert get.call_args.kwargs["params"]["address"] == "1208 Green St, Raleigh"


def test_no_match_is_an_empty_list(monkeypatch: pytest.MonkeyPatch):
    _answer(monkeypatch, {"result": {"addressMatches": []}})
    assert find_address("1 Nowhere") == []


def test_a_failed_request_is_not_reported_as_no_match(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setattr(geocoder.requests, "get", MagicMock(side_effect=requests.Timeout))
    with pytest.raises(GeocoderUnavailableError):
        find_address("1208 Green St, Raleigh")


def test_an_unexpected_answer_is_not_reported_as_no_match(monkeypatch: pytest.MonkeyPatch):
    _answer(monkeypatch, {"errors": ["down for maintenance"]})
    with pytest.raises(GeocoderUnavailableError):
        find_address("1208 Green St, Raleigh")
