"""Tests for POST /v1/zoning/lookup without a database."""

import pytest
from fastapi.testclient import TestClient

from app.adapters.zoning import ZoningUnavailableError
from app.api.app import app
from tests.api.test_feasibility_endpoint import _VALID_BODY

client = TestClient(app)
_BODY = {"polygon": _VALID_BODY["geometry"]}


@pytest.fixture(autouse=True)
def no_database(mocker):
    mocker.patch("app.adapters.zoning.get_engine", return_value=None)


def test_works_without_a_database():
    assert client.post("/v1/zoning/lookup", json=_BODY).json()["context"] is None


def test_a_failed_lookup_is_not_reported_as_no_zoning(mocker):
    mocker.patch("app.api.routes.zoning.find_zoning", side_effect=ZoningUnavailableError)
    assert client.post("/v1/zoning/lookup", json=_BODY).status_code == 503


def test_bad_outline_returns_400():
    resp = client.post("/v1/zoning/lookup", json={"polygon": {"type": "Point", "coordinates": []}})
    assert resp.status_code == 400


def test_results_without_a_lookup_list_overlays_as_not_checked():
    body = client.post("/v1/feasibility", json=_VALID_BODY).json()
    assert body["zoning"] is None
    assert "ZONING_OVERLAYS" in body["not_checked"]


def test_results_survive_when_the_zoning_tables_are_down(mocker):
    mocker.patch("app.api.zoning.load_source", side_effect=ZoningUnavailableError)
    district = {"code": "R-6", "label": "R-6", "conditional": False}
    context = {"source_id": 1, "districts": [district], "fully_covered": True}
    body = client.post("/v1/feasibility", json={**_VALID_BODY, "zoning_context": context}).json()
    assert body["scenarios"]
    assert "ZONING_OVERLAYS" in body["not_checked"]
