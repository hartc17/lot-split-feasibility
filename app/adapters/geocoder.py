"""Address lookup in the US Census geocoder.

It knows most house numbers in the country, but places them by their position in the street's
address range, so a point is usually some houses off.
"""

from __future__ import annotations

from dataclasses import dataclass

import requests

_URL = "https://geocoding.geo.census.gov/geocoder/locations/onelineaddress"
_BENCHMARK = "Public_AR_Current"
_TIMEOUT = 10  # seconds


class GeocoderUnavailableError(Exception):
    """The Census geocoder did not give a usable answer."""


@dataclass(frozen=True)
class AddressMatch:
    label: str
    lon: float
    lat: float


def find_address(address: str) -> list[AddressMatch]:
    """Return the matches for a one-line US address, or an empty list if there are none."""
    try:
        resp = requests.get(
            _URL,
            params={"address": address, "benchmark": _BENCHMARK, "format": "json"},
            timeout=_TIMEOUT,
        )
        resp.raise_for_status()
        return [
            AddressMatch(
                label=match["matchedAddress"],
                lon=match["coordinates"]["x"],
                lat=match["coordinates"]["y"],
            )
            for match in resp.json()["result"]["addressMatches"]
        ]
    except (requests.RequestException, KeyError) as exc:
        raise GeocoderUnavailableError(str(exc)) from exc
