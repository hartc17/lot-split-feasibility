"""Tests for flood zone storage and lookup, run as real spatial SQL."""

import pytest
from shapely import get_num_coordinates
from shapely.geometry import MultiPolygon, Point, Polygon, box, mapping
from sqlalchemy import Engine, text

from app.adapters import flood_zones
from app.adapters.flood_zones import FloodRisk, find_flood_zones, replace_flood_zones
from app.adapters.nfhl import FloodFeature

_MINIMAL = "AREA OF MINIMAL FLOOD HAZARD"
_PARCEL = box(-97.880, 29.990, -97.879, 29.991)
_WEST_THIRD = box(-97.890, 29.980, -97.8797, 30.000)
_EAST_REST = box(-97.8797, 29.980, -97.870, 30.000)


def _feature(zone: str, subtype: str | None, geometry: Polygon | MultiPolygon) -> FloodFeature:
    return FloodFeature(zone, subtype, mapping(geometry))


def _load(database: Engine, *features: FloodFeature, dfirm_id: str = "48209C") -> int:
    with database.begin() as connection:
        return replace_flood_zones(connection, dfirm_id, features)


def test_find_flood_zones_measures_share_of_parcel(database):
    _load(database, _feature("AE", None, _WEST_THIRD), _feature("X", _MINIMAL, _EAST_REST))
    lookup = find_flood_zones(_PARCEL)
    assert lookup.checked is True
    shares = {area.risk: area.parcel_share for area in lookup.areas}
    assert shares[FloodRisk.HIGH] == pytest.approx(0.3, abs=1e-6)
    assert shares[FloodRisk.MINIMAL] == pytest.approx(0.7, abs=1e-6)


def test_find_flood_zones_geometry_matches_shapely(database):
    river = Point(-97.8805, 29.9905).buffer(0.0012)
    _load(database, _feature("AE", "FLOODWAY", river), _feature("X", _MINIMAL, _EAST_REST))
    floodway = next(a for a in find_flood_zones(_PARCEL).areas if a.risk is FloodRisk.FLOODWAY)
    assert floodway.geometry.symmetric_difference(river).area < river.area * 1e-6
    expected_share = river.intersection(_PARCEL).area / _PARCEL.area
    assert floodway.parcel_share == pytest.approx(expected_share, rel=1e-6)


def test_find_flood_zones_nothing_loaded_is_unchecked(database):
    lookup = find_flood_zones(_PARCEL)
    assert lookup.checked is False
    assert lookup.areas == []


def test_find_flood_zones_part_of_parcel_unmapped_is_unchecked(database):
    _load(database, _feature("X", _MINIMAL, _EAST_REST))
    assert find_flood_zones(_PARCEL).checked is False


def test_find_flood_zones_undetermined_zone_is_unchecked(database):
    _load(database, _feature("D", None, _PARCEL.buffer(0.01)))
    assert find_flood_zones(_PARCEL).checked is False


def test_find_flood_zones_nearby_zone_is_returned_with_no_share(database):
    river = box(-97.8785, 29.980, -97.878, 30.000)
    _load(
        database,
        _feature("X", _MINIMAL, box(-97.890, 29.980, -97.8785, 30.000)),
        _feature("AE", None, river),
    )
    nearby = next(a for a in find_flood_zones(_PARCEL).areas if a.risk is FloodRisk.HIGH)
    assert nearby.parcel_share == 0


def test_replace_flood_zones_splits_large_areas_without_losing_any(database):
    lake = Point(-97.88, 29.99).buffer(0.01, quad_segs=2000)
    _load(database, _feature("A", None, lake))
    with database.connect() as connection:
        pieces, most_points, area = connection.execute(
            text("SELECT count(*), max(ST_NPoints(geom)), sum(ST_Area(geom)) FROM flood_zones")
        ).one()
    assert get_num_coordinates(lake) > 5000
    assert pieces > 1
    assert most_points <= 256
    assert area == pytest.approx(lake.area, rel=1e-9)


def test_replace_flood_zones_reload_replaces_only_that_map(database):
    _load(database, _feature("AE", None, _WEST_THIRD))
    _load(database, _feature("A", None, _EAST_REST), dfirm_id="48453K")
    assert _load(database, _feature("X", _MINIMAL, _WEST_THIRD)) == 1
    with database.connect() as connection:
        rows = connection.execute(text("SELECT DISTINCT dfirm_id, zone FROM flood_zones")).all()
    assert sorted(map(tuple, rows)) == [("48209C", "X"), ("48453K", "A")]


def test_replace_flood_zones_repairs_invalid_shape(database):
    bowtie = Polygon([(-97.88, 29.98), (-97.87, 29.99), (-97.87, 29.98), (-97.88, 29.99)])
    _load(database, _feature("AE", None, bowtie))
    with database.connect() as connection:
        all_valid = connection.execute(text("SELECT bool_and(ST_IsValid(geom)) FROM flood_zones"))
        assert all_valid.scalar_one() is True


def test_flood_zone_lookup_can_use_spatial_index(database):
    with database.connect() as connection:
        connection.execute(text("SET enable_seqscan = off"))
        plan = connection.execute(
            text(
                "EXPLAIN SELECT 1 FROM flood_zones "
                "WHERE ST_Intersects(geom, ST_MakeEnvelope(-97.9, 29.9, -97.8, 30.0, 4326))"
            )
        ).scalars()
        assert "ix_flood_zones_geom" in "\n".join(plan)


def test_replace_flood_zones_area_lost_by_database_raises_and_keeps_old_data(database, mocker):
    _load(database, _feature("X", _MINIMAL, _PARCEL.buffer(0.01)))
    # Some PostGIS versions return nothing for a very detailed shape they fail to process.
    stores_nothing = text(
        f"{flood_zones._INSERT_SQL.text.replace('RETURNING', 'WHERE false RETURNING')}"
    )
    mocker.patch.object(flood_zones, "_INSERT_SQL", stores_nothing)
    with pytest.raises(RuntimeError, match="AE"):
        _load(database, _feature("AE", None, _PARCEL))
    assert find_flood_zones(_PARCEL).checked is True


def test_replace_flood_zones_self_crossing_area_is_repaired(database):
    bow_tie = Polygon([(-97.88, 29.99), (-97.87, 30.0), (-97.87, 29.99), (-97.88, 30.0)])
    _load(database, _feature("AE", None, bow_tie))
    with database.connect() as connection:
        area = connection.execute(text("SELECT SUM(ST_Area(geom)) FROM flood_zones")).scalar()
    assert area == pytest.approx(0.01 * 0.01 / 2)
