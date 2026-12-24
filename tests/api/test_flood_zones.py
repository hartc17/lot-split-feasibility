"""Tests for how flood zones change the feasibility and split responses."""

import pytest
from fastapi.testclient import TestClient
from shapely.geometry import box, mapping

from app.adapters.flood_zones import FloodArea, FloodLookup, FloodRisk
from app.api.app import app

client = TestClient(app)

_WEST, _SOUTH, _EAST, _NORTH = -97.88000, 29.99000, -97.87934, 29.99057
_PARCEL = box(_WEST, _SOUTH, _EAST, _NORTH)
_MIDDLE = (_WEST + _EAST) / 2
_ZONING = {
    "min_lot_area_sqft": 5000,
    "min_lot_width_ft": 50,
    "setback_front_ft": 20,
    "setback_side_ft": 5,
    "setback_rear_ft": 10,
}
_BODY = {"geometry": mapping(_PARCEL), "frontage_edge_indices": [2], "zoning": _ZONING}


@pytest.fixture
def flood(mocker):
    def _set(*areas: tuple[FloodRisk, object], checked: bool = True) -> None:
        lookup = FloodLookup(
            checked=checked,
            areas=[
                FloodArea("AE", risk, shape, shape.intersection(_PARCEL).area / _PARCEL.area)
                for risk, shape in areas
            ],
        )
        for route in ("feasibility", "split"):
            mocker.patch(f"app.api.routes.{route}.find_flood_zones", return_value=lookup)

    return _set


def _run(**extra) -> dict:
    resp = client.post("/v1/feasibility", json={**_BODY, **extra})
    assert resp.status_code == 200, resp.text
    return resp.json()


def test_feasibility_no_flood_data_lists_flood_zones_as_not_checked():
    data = _run()
    assert "FLOOD_ZONES" in data["not_checked"]
    assert data["flood_zones"] == []


def test_feasibility_flood_free_parcel_is_checked_and_unchanged(flood):
    before = _run()
    flood((FloodRisk.MINIMAL, _PARCEL.buffer(0.001)))
    after = _run()
    assert "FLOOD_ZONES" not in after["not_checked"]
    assert after["flood_zones"] == []
    assert after["scenarios"] == before["scenarios"]


def test_feasibility_high_risk_zone_warns_and_lowers_score(flood):
    before = _run()["score"]["overall"]
    flood((FloodRisk.HIGH, box(_WEST, _SOUTH, _MIDDLE, _NORTH)))
    data = _run()
    messages = [f["message"] for f in data["scenarios"][0]["risk_flags"]]
    assert len(messages) == 1
    assert "high-risk flood zone (Zone AE)" in messages[0]
    assert "Lot 1 (50%), Lot 2 (50%)" in messages[0]
    assert data["score"]["overall"] < before
    assert data["flood_zones"][0]["parcel_pct"] == pytest.approx(0.5, abs=1e-3)


def test_feasibility_moderate_zone_costs_less_than_high_risk(flood):
    half = box(_WEST, _SOUTH, _MIDDLE, _NORTH)
    flood((FloodRisk.HIGH, half))
    high = _run()["score"]["overall"]
    flood((FloodRisk.MODERATE, half))
    assert _run()["score"]["overall"] > high


def test_feasibility_floodway_over_parcel_blocks_every_split(flood):
    flood((FloodRisk.FLOODWAY, _PARCEL.buffer(0.001)))
    data = _run()
    assert data["scenarios"] == []
    assert data["score"]["recommendation"] == "NOT_FEASIBLE"
    assert "floodway" in data["disqualifying_flags"][0]["message"]


def test_feasibility_floodway_strip_shrinks_buildable_area_only(flood):
    before = _run()["scenarios"][0]["lots"]
    flood((FloodRisk.FLOODWAY, box(_WEST, _SOUTH, _EAST, _SOUTH + 0.0002)))
    after = _run()["scenarios"][0]["lots"]
    assert [lot["area_sqft"] for lot in after] == [lot["area_sqft"] for lot in before]
    assert after[0]["buildable_area"] != before[0]["buildable_area"]


def test_split_section_in_floodway_is_not_buildable(flood):
    flood((FloodRisk.FLOODWAY, box(_WEST, _SOUTH, _MIDDLE, _NORTH)))
    cut = {"type": "LineString", "coordinates": [[_MIDDLE, _SOUTH], [_MIDDLE, _NORTH]]}
    resp = client.post("/v1/split/compute", json={**_BODY, "split_lines": [cut]})
    assert resp.status_code == 200, resp.text
    data = resp.json()
    assert sorted(s["has_buildable_envelope"] for s in data["sections"]) == [False, True]
    assert "FLOOD_ZONE_EXPOSURE" in data["flags"]
    assert _run(split_lines=[cut])["manual_split"]["all_sections_viable"] is False
