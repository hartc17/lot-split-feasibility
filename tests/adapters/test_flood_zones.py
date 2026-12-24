"""Tests for flood zone classification and for running without a database."""

import pytest
from shapely.geometry import box
from sqlalchemy.exc import OperationalError

from app.adapters.flood_zones import FloodLookup, FloodRisk, classify, find_flood_zones

_PARCEL = box(-97.880, 29.990, -97.879, 29.991)


@pytest.mark.parametrize(
    ("zone", "subtype", "expected"),
    [
        ("AE", "FLOODWAY", FloodRisk.FLOODWAY),
        ("AE", "ADMINISTRATIVE FLOODWAY", FloodRisk.FLOODWAY),
        ("AE", None, FloodRisk.HIGH),
        ("A", None, FloodRisk.HIGH),
        ("AO", None, FloodRisk.HIGH),
        ("VE", None, FloodRisk.HIGH),
        ("X", "0.2 PCT ANNUAL CHANCE FLOOD HAZARD", FloodRisk.MODERATE),
        ("X", "AREA WITH REDUCED FLOOD RISK DUE TO LEVEE", FloodRisk.MODERATE),
        ("X", "AREA OF MINIMAL FLOOD HAZARD", FloodRisk.MINIMAL),
        ("X", None, FloodRisk.UNDETERMINED),
        ("D", None, FloodRisk.UNDETERMINED),
        ("OPEN WATER", None, FloodRisk.UNDETERMINED),
        ("AREA NOT INCLUDED", None, FloodRisk.UNDETERMINED),
    ],
)
def test_classify_fema_zone_returns_risk(zone, subtype, expected):
    assert classify(zone, subtype) is expected


def test_find_flood_zones_without_database_is_unchecked():
    assert find_flood_zones(_PARCEL) == FloodLookup(checked=False)


def test_find_flood_zones_database_down_is_unchecked(mocker):
    engine = mocker.patch("app.adapters.flood_zones.get_engine").return_value
    engine.connect.side_effect = OperationalError("connect", {}, Exception("refused"))
    assert find_flood_zones(_PARCEL) == FloodLookup(checked=False)
