"""Tests for the FEMA flood layer client (HTTP mocked)."""

from unittest.mock import MagicMock

import pytest
import requests

from app.adapters.nfhl import fetch_flood_features


@pytest.fixture
def fema(mocker):
    """A fake FEMA service. Requests that include a row in `too_big` alongside others fail."""

    def _serve(total: int, *, available: int | None = None, too_big: int | None = None):
        rows = range(total if available is None else available)

        def post(url: str, data: dict, timeout: int) -> MagicMock:
            resp = MagicMock()
            if data.get("returnCountOnly"):
                resp.json.return_value = {"count": total}
                return resp
            start = data["resultOffset"]
            page = rows[start : start + data["resultRecordCount"]]
            if too_big in page and len(page) > 1:
                resp.raise_for_status.side_effect = requests.HTTPError("500")
            resp.json.return_value = {
                "features": [
                    {
                        "properties": {"FLD_ZONE": f"Z{row}", "ZONE_SUBTY": None},
                        "geometry": {"type": "Polygon", "coordinates": []},
                    }
                    for row in page
                ]
            }
            return resp

        return mocker.patch("app.adapters.nfhl.requests.Session.post", side_effect=post)

    return _serve


def test_fetch_flood_features_reads_every_page(fema):
    fema(250)
    assert [f.zone for f in fetch_flood_features("48209C")] == [f"Z{i}" for i in range(250)]


def test_fetch_flood_features_oversized_area_is_fetched_alone(fema):
    fema(120, too_big=57)
    assert [f.zone for f in fetch_flood_features("48209C")] == [f"Z{i}" for i in range(120)]


def test_fetch_flood_features_missing_areas_raises(fema):
    fema(250, available=180)
    with pytest.raises(RuntimeError, match="180 of 250"):
        list(fetch_flood_features("48209C"))


def test_fetch_flood_features_unknown_map_yields_nothing(fema):
    fema(0)
    assert list(fetch_flood_features("00000X")) == []


def test_fetch_flood_features_error_body_raises(mocker):
    resp = MagicMock()
    resp.json.return_value = {"error": {"code": 400, "message": "Invalid query"}}
    mocker.patch("app.adapters.nfhl.requests.Session.post", return_value=resp)
    with pytest.raises(RuntimeError, match="Invalid query"):
        list(fetch_flood_features("48209C"))
