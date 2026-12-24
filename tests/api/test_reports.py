"""Tests for the report endpoints without a database."""

import uuid

import pytest
from fastapi.testclient import TestClient

from app.api.app import app
from tests.api.test_feasibility_endpoint import _VALID_BODY

client = TestClient(app)
_BODY = {**_VALID_BODY, "label": "Test parcel"}


@pytest.fixture(autouse=True)
def no_database(mocker):
    mocker.patch("app.adapters.reports.get_engine", return_value=None)


def test_create_report_without_database_returns_503():
    resp = client.post("/v1/reports", json=_BODY)
    assert resp.status_code == 503
    assert "database" in resp.json()["detail"]


def test_get_report_without_database_returns_503():
    assert client.get(f"/v1/reports/{uuid.uuid4()}").status_code == 503


def test_get_report_mistyped_link_returns_404():
    resp = client.get("/v1/reports/not-a-report")
    assert resp.status_code == 404
    assert resp.json()["detail"] == "This report does not exist."


def test_create_report_too_detailed_returns_413(mocker):
    mocker.patch("app.api.routes.reports.MAX_REPORT_BYTES", 100)
    assert client.post("/v1/reports", json=_BODY).status_code == 413


@pytest.mark.parametrize("label", ["", "x" * 101])
def test_create_report_bad_label_returns_422(label):
    assert client.post("/v1/reports", json={**_BODY, "label": label}).status_code == 422


def test_report_page_serves_the_app_and_asks_not_to_be_indexed():
    resp = client.get(f"/r/{uuid.uuid4()}")
    assert resp.status_code == 200
    assert '<div id="root">' in resp.text
    assert resp.headers["x-robots-tag"] == "noindex"
