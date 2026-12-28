"""Zoning lookup against recorded answers from Raleigh's layers. No network calls."""

import json
from types import SimpleNamespace

import pytest
import requests
from shapely.geometry import box, mapping

from app.adapters.arcgis import ArcGISQueryError
from app.adapters.zoning import FoundOverlay, ZoningUnavailableError, find_zoning

_FT = 1 / 364_000  # degrees of latitude in a foot, close enough for a test
_WEST, _SOUTH = -78.648, 35.7654
_PARCEL = box(_WEST, _SOUTH, _WEST + 0.0004, _SOUTH + 150 * _FT)
_SOURCE = SimpleNamespace(
    id=1,
    jurisdiction=SimpleNamespace(name="Raleigh"),
    districts_url="https://example.com/Zoning/MapServer/0",
    overlays_url="https://example.com/Overlays/MapServer",
    overlay_name_field="Overlay Name",
    overlays={"9": {}, "10": {}},
    field_map={
        "code": "ZONE_TYPE",
        "label": "ZONING",
        "conditional": "CONDITIONAL",
        "conditions_url": "COND_LINK",
    },
)


def _zone(label: str, south_ft: float, north_ft: float, link: str | None = None) -> dict:
    """A district from south_ft to north_ft above the parcel's south line, wider than the parcel."""
    area = box(_WEST - 0.01, _SOUTH + south_ft * _FT, _WEST + 0.01, _SOUTH + north_ft * _FT)
    return {
        "geometry": mapping(area),
        "properties": {
            "ZONE_TYPE": label.removesuffix("-CU"),
            "ZONING": label,
            "CONDITIONAL": "-CU" if label.endswith("-CU") else " ",
            "COND_LINK": link,
        },
    }


@pytest.fixture
def ask(mocker):
    """Makes the city's server answer with these districts and overlays."""
    mocker.patch("app.adapters.zoning._source_at", return_value=_SOURCE)
    request = mocker.patch("app.adapters.zoning.request_arcgis")

    def answer(districts: list[dict], overlays: list[dict] | None = None):
        request.side_effect = lambda url, params: (
            {"features": districts} if url.endswith("/query") else {"results": overlays or []}
        )
        return find_zoning(_PARCEL)

    answer.request = request
    return answer


def test_one_district(ask):
    found = ask([_zone("R-6", -500, 500)])
    assert [(d.code, d.label, d.conditional) for d in found.districts] == [("R-6", "R-6", False)]
    assert found.fully_covered
    assert found.overlays == []


def test_the_question_leaves_out_the_parcel_edge(ask):
    """A neighboring district that only touches the lot line, or strays a foot over it, is not ours."""
    ask([_zone("R-6", -500, 500)])
    asked = ask.request.call_args_list[0].args[1]["geometry"]
    south = min(y for _, y in json.loads(asked)["rings"][0])
    assert (south - _SOUTH) / _FT == pytest.approx(2, abs=0.1)


def test_two_districts_are_both_named(ask):
    found = ask([_zone("R-6", -500, 70), _zone("OX-3", 70, 500)])
    assert [d.label for d in found.districts] == ["OX-3", "R-6"]
    assert found.fully_covered


def test_a_parcel_partly_outside_the_map_is_not_fully_covered(ask):
    assert not ask([_zone("R-6", -500, 70)]).fully_covered


def test_conditional_zoning_keeps_a_safe_link(ask):
    [district] = ask([_zone("R-6-CU", -500, 500, "https://city.gov/Z-1.pdf")]).districts
    assert (district.code, district.conditional) == ("R-6", True)
    assert district.conditions_url == "https://city.gov/Z-1.pdf"
    [district] = ask([_zone("R-6-CU", -500, 500, "javascript:alert(1)")]).districts
    assert district.conditions_url is None


def test_overlays_are_named_once(ask):
    result = {"layerId": 9, "attributes": {"Overlay Name": "King Charles (South)"}}
    unnamed = {"layerId": 10, "attributes": {"Overlay Name": "Null"}}
    found = ask([_zone("R-4", -500, 500)], [unnamed, result, result])
    assert found.overlays == [FoundOverlay(9, "King Charles (South)"), FoundOverlay(10, None)]
    assert ask.request.call_args.args[1]["layers"] == "all:9,10"


def test_a_place_the_city_does_not_zone_is_not_covered(ask):
    assert ask([]) is None


@pytest.mark.parametrize("error", [requests.Timeout(), ArcGISQueryError("busy"), ValueError()])
def test_a_map_that_is_down_is_not_no_zoning(ask, error: Exception):
    ask.request.side_effect = error
    with pytest.raises(ZoningUnavailableError):
        find_zoning(_PARCEL)


def test_overlays_that_cannot_be_checked_fail_the_whole_lookup(ask):
    """Rules must not be offered while an overlay that changes them could have been missed."""

    def answer(url: str, params: dict) -> dict:
        if url.endswith("/identify"):
            raise requests.Timeout
        return {"features": [_zone("R-4", -500, 500)]}

    ask.request.side_effect = answer
    with pytest.raises(ZoningUnavailableError):
        find_zoning(_PARCEL)
