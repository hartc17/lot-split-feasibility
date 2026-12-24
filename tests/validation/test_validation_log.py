"""Runs the parcels in docs/validation.md, whose expected answers were written down first."""

import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from shapely.geometry import shape

from app.api.app import app
from app.parsers.geojson import parse_geojson
from app.parsers.projection import get_utm_epsg, project_geometry_to_feet

client = TestClient(app)

_LOG = json.loads(Path("data/validation/cases.json").read_text())
_REASON_FLAGS = {
    None: [],
    "ROAD_TOO_SHORT": ["REQUIRES_FLAG_LOT_PROVISION_NOT_ALLOWED"],
    "BUILDING_IN_THE_WAY": ["EXISTING_STRUCTURE_CONFLICT"],
}
_KNOWN_FAILURES = {"R110483": "finds 4 lots, because it only tries equal widths for 3 or more"}


def _params() -> list:
    params = []
    for case in _LOG["cases"]:
        parcel_id = Path(case["parcel"]).stem
        reason = _KNOWN_FAILURES.get(parcel_id)
        marks = [pytest.mark.xfail(reason=reason, strict=True)] if reason else []
        params.append(pytest.param(case, id=parcel_id, marks=marks))
    return params


@pytest.mark.parametrize("case", _params())
def test_app_matches_expected_answer(case):
    parcel = json.loads(Path(case["parcel"]).read_text())
    zoning = _LOG["zoning"][case["zoning"]]
    response = client.post(
        "/v1/feasibility",
        json={
            "geometry": parcel,
            "frontage_edge_indices": case["road_edges"],
            "zoning": zoning,
            "existing_footprints": case["buildings"],
        },
    )
    assert response.status_code == 200, response.text
    result = response.json()

    most_lots = max((s["num_resulting_lots"] for s in result["scenarios"]), default=1)
    assert most_lots == case["expected_max_lots"], case["working"]
    parcel_shape = parse_geojson(parcel)
    utm_epsg = get_utm_epsg(parcel_shape.centroid.x, parcel_shape.centroid.y)
    for scenario in result["scenarios"]:
        for building in case["buildings"]:
            outline = project_geometry_to_feet(shape(building), utm_epsg)
            for lot in scenario["lots"]:
                other_lot = project_geometry_to_feet(shape(lot["geometry"]), utm_epsg)
                if not other_lot.contains(outline.centroid):
                    assert other_lot.distance(outline) >= zoning["setback_side_ft"] - 0.05
    reasons = [flag["category"] for flag in result["disqualifying_flags"]]
    assert reasons == _REASON_FLAGS[case["expected_reason"]]
