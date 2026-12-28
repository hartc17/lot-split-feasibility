"""The zoning rows the migrations add, and what the API makes of them."""

from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine, text

from app.api.app import app
from tests.api.test_feasibility_endpoint import _VALID_BODY

client = TestClient(app)


@pytest.fixture
def source_id(database: Engine) -> int:
    with database.begin() as connection:
        return connection.scalar(text("SELECT id FROM zoning_sources"))


@pytest.fixture
def undated_r6(database: Engine) -> Iterator[None]:
    change = "UPDATE zoning_districts SET last_verified_date = {} WHERE code = 'R-6'"
    with database.begin() as connection:
        connection.execute(text(change.format("NULL")))
    yield
    with database.begin() as connection:
        connection.execute(text(change.format("'2026-12-28'")))


def _check(source_id: int, *codes: str, overlays: tuple = (), **changes) -> dict:
    districts = [
        {"code": c.removesuffix("-CU"), "label": c, "conditional": "-CU" in c} for c in codes
    ]
    context = {
        "source_id": source_id,
        "districts": districts,
        "overlays": [{"layer_id": i, "name": name} for i, name in overlays],
        "fully_covered": True,
        **changes,
    }
    resp = client.post("/v1/feasibility", json={**_VALID_BODY, "zoning_context": context})
    assert resp.status_code == 200, resp.text
    return resp.json()


# Raleigh UDO Sec. 2.2.1, detached house: area, width, front, side, rear, depth.
@pytest.mark.parametrize(
    ("code", "expected"),
    [
        ("R-1", (40_000, 100, 20, 10, 30, 100)),
        ("R-2", (20_000, 80, 20, 10, 30, 100)),
        ("R-4", (10_000, 65, 20, 10, 30, 100)),
        ("R-6", (6_000, 50, 10, 5, 20, 80)),
        ("R-10", (4_000, 45, 10, 5, 20, 60)),
    ],
)
def test_raleigh_rules_match_the_code(source_id: int, code: str, expected: tuple):
    zoning = _check(source_id, code)["zoning"]
    rules, values = zoning["rules"], zoning["rules"]["values"]
    keys = ("min_lot_area_sqft", "min_lot_width_ft")
    setbacks = ("setback_front_ft", "setback_side_ft", "setback_rear_ft")
    assert tuple(values[k] for k in (*keys, *setbacks)) == expected[:5]
    assert rules["not_tested"][0] == f"Each lot must be at least {expected[5]} ft deep."
    assert rules["url"].startswith("https://udo.raleighnc.gov/")
    assert rules["checked_on"] == "2026-12-28"
    assert zoning["rules_apply"]


def test_only_r1_has_a_density_limit(source_id: int):
    limit = "At most 1 home per acre of the whole site."
    assert limit in _check(source_id, "R-1")["zoning"]["rules"]["not_tested"]
    assert limit not in _check(source_id, "R-2")["zoning"]["rules"]["not_tested"]


def test_rules_without_a_date_are_never_used(source_id: int, undated_r6: None):
    assert _check(source_id, "R-6")["zoning"]["rules"] is None


@pytest.mark.parametrize("code", ["RX-3", "R-60", "r-6"])
def test_a_code_without_rules_on_file_is_not_guessed(source_id: int, code: str):
    zoning = _check(source_id, code)["zoning"]
    assert (zoning["rules"], zoning["districts"][0]["label"]) == (None, code)


def test_a_conservation_neighborhood_has_rules_of_its_own(source_id: int):
    body = _check(source_id, "R-4", overlays=((9, "Brookhaven (South)"),))
    [overlay] = body["zoning"]["overlays"]
    assert overlay["name"] == "Neighborhood Conservation Overlay: Brookhaven (South)"
    assert not body["zoning"]["rules_apply"]
    assert body["score"]["recommendation"] != "PURSUE"


def test_a_watershed_overlay_keeps_the_district_rules(source_id: int):
    zoning = _check(source_id, "R-4", overlays=((2, None),))["zoning"]
    assert zoning["rules_apply"]
    assert zoning["overlays"][0]["name"] == "Urban Watershed Protection Overlay"


def test_two_districts_get_no_rules(source_id: int):
    zoning = _check(source_id, "R-4", "R-6")["zoning"]
    assert (zoning["rules"], zoning["rules_apply"]) == (None, False)


def test_conditional_zoning_is_never_a_plain_pursue(source_id: int):
    assert _check(source_id, "R-6")["score"]["recommendation"] == "PURSUE"
    assert _check(source_id, "R-6-CU")["score"]["recommendation"] == "PURSUE_WITH_CAUTION"


def test_part_of_the_parcel_outside_the_map(source_id: int):
    assert not _check(source_id, "R-6", fully_covered=False)["zoning"]["rules_apply"]


def test_an_unknown_source_leaves_overlays_not_checked(source_id: int):
    known, unknown = _check(source_id, "R-6"), _check(9_999, "R-6")
    assert "ZONING_OVERLAYS" not in known["not_checked"]
    assert unknown["zoning"] is None
    assert "ZONING_OVERLAYS" in unknown["not_checked"]


def test_a_saved_report_keeps_the_source_of_its_rules(source_id: int, mocker):
    context = {
        "source_id": source_id,
        "districts": [{"code": "R-6", "label": "R-6", "conditional": False}],
        "fully_covered": True,
    }
    created = client.post(
        "/v1/reports", json={**_VALID_BODY, "zoning_context": context, "label": "Test"}
    ).json()
    mocker.patch("app.adapters.zoning.get_engine", return_value=None)
    saved = client.get(f"/v1/reports/{created['id']}").json()["result"]["zoning"]
    assert saved["rules"]["section"] == "Raleigh UDO Sec. 2.2.1, detached house"


def test_places_outside_the_map_are_not_asked_about(database: Engine, mocker):
    request = mocker.patch("app.adapters.zoning.request_arcgis")
    resp = client.post("/v1/zoning/lookup", json={"polygon": _VALID_BODY["geometry"]})
    assert resp.json() == {"context": None, "zoning": None, "conditions_urls": []}
    request.assert_not_called()
