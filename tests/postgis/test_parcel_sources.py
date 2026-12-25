"""Which parcel layer covers a point, using the rows the migrations add."""

import pytest
import requests
from sqlalchemy import Engine

from app.adapters.parcel_lookup import ParcelLookupUnavailableError, find_parcel


@pytest.mark.parametrize(
    ("place", "lon", "lat"),
    [
        ("Raleigh", -78.64, 35.78),
        ("Murphy, in the far west", -84.03, 35.09),
        ("Kitty Hawk, on the coast", -75.70, 36.07),
        ("Calabash, on the southern border", -78.57, 33.89),
    ],
)
def test_north_carolina_is_covered(database: Engine, mocker, place: str, lon: float, lat: float):
    fetch = mocker.patch(
        "app.adapters.parcel_lookup.ArcGISParcelAdapter.fetch_by_location", return_value=None
    )
    found = find_parcel(lon, lat)
    assert (found.source, found.parcel) == ("NC OneMap", None)
    fetch.assert_called_once_with(lat=lat, lon=lon)


@pytest.mark.parametrize(
    ("place", "lon", "lat"),
    [("Virginia Beach", -75.98, 36.85), ("Columbia, SC", -81.03, 34.0), ("Kyle", -97.88, 29.99)],
)
def test_other_states_are_not(database: Engine, mocker, place: str, lon: float, lat: float):
    fetch = mocker.patch("app.adapters.parcel_lookup.ArcGISParcelAdapter.fetch_by_location")
    assert find_parcel(lon, lat).source is None
    fetch.assert_not_called()


def test_a_layer_that_is_down_is_not_no_parcel(database: Engine, mocker):
    mocker.patch(
        "app.adapters.parcel_lookup.ArcGISParcelAdapter.fetch_by_location",
        side_effect=requests.Timeout,
    )
    with pytest.raises(ParcelLookupUnavailableError):
        find_parcel(-78.64, 35.78)
