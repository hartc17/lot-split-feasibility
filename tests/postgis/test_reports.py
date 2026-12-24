"""Tests for saving a report and opening its link, against a real database."""

import uuid

from fastapi.testclient import TestClient
from sqlalchemy import create_engine

from app.api.app import app
from tests.api.test_feasibility_endpoint import _VALID_BODY

client = TestClient(app)
_BODY = {**_VALID_BODY, "label": "Test parcel"}


def test_report_link_returns_what_was_saved(database):
    created = client.post("/v1/reports", json=_BODY)
    assert created.status_code == 201
    report = client.get(f"/v1/reports/{created.json()['id']}").json()
    assert report["label"] == "Test parcel"
    assert report["request"]["zoning"]["min_lot_area_sqft"] == 6825
    assert report["result"] == client.post("/v1/feasibility", json=_VALID_BODY).json()


def test_report_keeps_its_answer_when_the_engine_changes(database, mocker):
    report_id = client.post("/v1/reports", json=_BODY).json()["id"]
    before = client.get(f"/v1/reports/{report_id}").json()
    mocker.patch("app.api.routes.reports.run_feasibility", side_effect=AssertionError)
    assert client.get(f"/v1/reports/{report_id}").json() == before


def test_report_ignores_a_result_sent_by_the_browser(database):
    forged = {**_BODY, "result": {"score": {"overall": 100}}}
    report_id = client.post("/v1/reports", json=forged).json()["id"]
    result = client.get(f"/v1/reports/{report_id}").json()["result"]
    assert result == client.post("/v1/feasibility", json=_VALID_BODY).json()


def test_get_report_unknown_id_returns_404(database):
    assert client.get(f"/v1/reports/{uuid.uuid4()}").status_code == 404


def test_create_report_when_storage_is_full_returns_503(database, mocker):
    mocker.patch("app.adapters.reports.MAX_REPORTS", 1)
    assert client.post("/v1/reports", json=_BODY).status_code == 201
    resp = client.post("/v1/reports", json=_BODY)
    assert resp.status_code == 503
    assert "full" in resp.json()["detail"]


def test_get_report_database_unreachable_returns_503(mocker):
    engine = create_engine("postgresql://nobody@localhost:1/none")
    mocker.patch("app.adapters.reports.get_engine", return_value=engine)
    resp = client.get(f"/v1/reports/{uuid.uuid4()}")
    assert resp.status_code == 503
    assert "localhost" not in resp.json()["detail"]
