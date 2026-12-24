"""Stores FEMA flood zones in PostGIS and finds the ones around a parcel."""

import json
import logging
import math
from collections.abc import Iterable
from dataclasses import dataclass, field
from enum import StrEnum

from shapely import from_wkb, make_valid, to_wkb
from shapely.geometry import mapping, shape
from shapely.geometry.base import BaseGeometry
from sqlalchemy import Connection, text
from sqlalchemy.exc import SQLAlchemyError

from app.adapters.db import get_engine
from app.adapters.nfhl import FloodFeature

_LOG = logging.getLogger(__name__)

_CONTEXT_MARGIN_DEG = 0.004  # about 1,400 ft, so the map shows where the water is
_AREA_TOLERANCE = 1e-6
_FULL_COVERAGE = 0.999  # shared zone borders do not add up to exactly 1

_INSERT_SQL = text("""
    INSERT INTO flood_zones (dfirm_id, zone, subtype, geom)
    SELECT :dfirm_id, :zone, :subtype, part.geom
    FROM ST_Subdivide(
        ST_CollectionExtract(ST_GeomFromWKB(:geometry, 4326), 3), 256
    ) AS piece(geom)
    CROSS JOIN LATERAL ST_Dump(piece.geom) AS part
    RETURNING ST_Area(geom)
""")

_NEARBY_SQL = text("""
    WITH parcel AS (
        SELECT ST_SetSRID(ST_GeomFromGeoJSON(:parcel), 4326) AS geom
    ), view AS (
        SELECT ST_Envelope(ST_Expand(geom, :margin)) AS geom FROM parcel
    )
    SELECT
        zone,
        subtype,
        ST_AsBinary(
            ST_CollectionExtract(ST_Union(ST_Intersection(flood_zones.geom, view.geom)), 3)
        ) AS geom,
        SUM(ST_Area(ST_Intersection(flood_zones.geom, parcel.geom))) / ST_Area(parcel.geom)
            AS parcel_share
    FROM flood_zones, parcel, view
    WHERE ST_Intersects(flood_zones.geom, view.geom)
    GROUP BY zone, subtype, parcel.geom
""")


class FloodRisk(StrEnum):
    FLOODWAY = "FLOODWAY"
    HIGH = "HIGH"
    MODERATE = "MODERATE"
    MINIMAL = "MINIMAL"
    UNDETERMINED = "UNDETERMINED"


@dataclass(frozen=True)
class FloodArea:
    zone: str
    risk: FloodRisk
    geometry: BaseGeometry  # EPSG:4326, clipped to the parcel's surroundings
    parcel_share: float  # 0.0-1.0


@dataclass(frozen=True)
class FloodLookup:
    """Flood areas around a parcel. checked is False if any part of the parcel has no known risk."""

    checked: bool
    areas: list[FloodArea] = field(default_factory=list)


def classify(zone: str, subtype: str | None) -> FloodRisk:
    """Turn FEMA's zone codes into the risk they stand for."""
    subtype = subtype or ""
    if "FLOODWAY" in subtype:
        return FloodRisk.FLOODWAY
    if zone.startswith(("A", "V")) and zone != "AREA NOT INCLUDED":
        return FloodRisk.HIGH
    if zone == "X" and subtype == "AREA OF MINIMAL FLOOD HAZARD":
        return FloodRisk.MINIMAL
    if zone == "X" and subtype:
        return FloodRisk.MODERATE
    return FloodRisk.UNDETERMINED


def replace_flood_zones(
    connection: Connection, dfirm_id: str, features: Iterable[FloodFeature]
) -> int:
    """Swap in a fresh copy of one FEMA map. Returns the number of areas stored.

    Raises RuntimeError if the database stored less land than it was given, because a silent gap
    would make flood-prone land look unmapped.
    """
    connection.execute(
        text("DELETE FROM flood_zones WHERE dfirm_id = :dfirm_id"), {"dfirm_id": dfirm_id}
    )
    count = 0
    for feature in features:
        # Repaired here because ST_MakeValid returns NULL for some detailed shapes on PostGIS 3.3.
        geometry = make_valid(shape(feature.geometry))
        stored_areas = connection.execute(
            _INSERT_SQL,
            {
                "dfirm_id": dfirm_id,
                "zone": feature.zone,
                "subtype": feature.subtype,
                "geometry": to_wkb(geometry),
            },
        ).scalars()
        stored = sum(stored_areas)
        if not math.isclose(stored, geometry.area, rel_tol=_AREA_TOLERANCE, abs_tol=1e-12):
            raise RuntimeError(
                f"Only {stored:.3g} of {geometry.area:.3g} square degrees were stored "
                f"for a zone {feature.zone} area in {dfirm_id}"
            )
        count += 1
    return count


def find_flood_zones(parcel_4326: BaseGeometry) -> FloodLookup:
    """Find flood zones on and around a parcel, or report them unchecked if there is no data."""
    engine = get_engine()
    if engine is None:
        return FloodLookup(checked=False)
    params = {"parcel": json.dumps(mapping(parcel_4326)), "margin": _CONTEXT_MARGIN_DEG}
    try:
        with engine.connect() as connection:
            rows = connection.execute(_NEARBY_SQL, params).all()
    except SQLAlchemyError as exc:
        _LOG.warning("Flood zone lookup failed: %s", exc)
        return FloodLookup(checked=False)

    areas = [
        FloodArea(
            zone=row.zone,
            risk=classify(row.zone, row.subtype),
            geometry=from_wkb(bytes(row.geom)),
            parcel_share=row.parcel_share,
        )
        for row in rows
    ]
    known_share = sum(a.parcel_share for a in areas if a.risk is not FloodRisk.UNDETERMINED)
    return FloodLookup(checked=known_share >= _FULL_COVERAGE, areas=areas)
