"""Tests for find_parcel when the public layer is slow or down. No network or database."""

from threading import Event
from types import SimpleNamespace
from unittest.mock import MagicMock

import pytest
import requests

from app.adapters.arcgis import ArcGISQueryError
from app.adapters.parcel_lookup import ParcelLookupUnavailableError, find_parcel

_FETCH = "app.adapters.parcel_lookup.ArcGISParcelAdapter.fetch_by_location"


@pytest.fixture(autouse=True)
def source(mocker) -> None:
    layer = SimpleNamespace(
        name="NC OneMap", layer_url="https://example.com/0", field_map={"apn": "parno"}
    )
    mocker.patch("app.adapters.parcel_lookup._source_at", return_value=layer)


@pytest.mark.parametrize("failure", [requests.Timeout(), ArcGISQueryError("busy")])
def test_one_failure_is_retried(mocker, failure: Exception):
    parcel = MagicMock()
    fetch = mocker.patch(_FETCH, side_effect=[failure, parcel])
    assert find_parcel(-78.6478, 35.7655).parcel is parcel
    assert fetch.call_count == 2


def test_a_stalled_request_is_overtaken_by_a_second_one(mocker):
    mocker.patch("app.adapters.parcel_lookup._STALLED_AFTER_S", 0.05)
    parcel, test_is_over = MagicMock(), Event()
    answers = iter([lambda: test_is_over.wait(5), lambda: parcel])
    mocker.patch(_FETCH, side_effect=lambda **_: next(answers)())
    try:
        assert find_parcel(-78.6478, 35.7655).parcel is parcel
    finally:
        test_is_over.set()


def test_gives_up_after_the_second_failure(mocker):
    fetch = mocker.patch(_FETCH, side_effect=requests.Timeout)
    with pytest.raises(ParcelLookupUnavailableError):
        find_parcel(-78.6478, 35.7655)
    assert fetch.call_count == 2


def test_an_unclear_parcel_is_not_retried(mocker):
    fetch = mocker.patch(_FETCH, side_effect=ValueError("More than one parcel overlaps here."))
    with pytest.raises(ValueError):
        find_parcel(-78.6478, 35.7655)
    assert fetch.call_count == 1
