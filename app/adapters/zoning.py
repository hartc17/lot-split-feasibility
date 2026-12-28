"""Finds the zoning of a parcel on a city's public map, and the rules on file for it."""

import json
import logging
from dataclasses import dataclass

import requests
from shapely import make_valid
from shapely.geometry import Polygon, mapping, shape
from shapely.ops import unary_union
from sqlalchemy import Select, func, select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session, joinedload

from app.adapters.arcgis import ArcGISQueryError, request_arcgis
from app.adapters.db import get_engine
from app.models import ZoningDistrict, ZoningSource
from app.parsers.projection import get_utm_epsg, project_geometry_to_feet, unproject_from_feet

_LOG = logging.getLogger(__name__)

# Zoning lines stray from parcel lines by up to a foot where both follow the same boundary.
_LINE_NOISE_FT = 2
_FULL_COVERAGE = 0.99


class ZoningUnavailableError(Exception):
    """A zoning map covers this parcel, or may cover it, but could not be asked."""


@dataclass(frozen=True)
class FoundDistrict:
    code: str
    label: str  # the code with its height, frontage and conditions, such as "OX-3-CU"
    conditional: bool
    conditions_url: str | None


@dataclass(frozen=True)
class FoundOverlay:
    layer_id: int
    name: str | None  # which one, such as the neighborhood


@dataclass(frozen=True)
class ZoningLookup:
    source_id: int
    districts: list[FoundDistrict]
    overlays: list[FoundOverlay]
    fully_covered: bool


def find_zoning(polygon_4326: Polygon) -> ZoningLookup | None:
    """None when no zoning map on file includes this parcel."""
    source = _source_at(polygon_4326)
    if source is None:
        return None
    utm_epsg = get_utm_epsg(polygon_4326.centroid.x, polygon_4326.centroid.y)
    parcel_ft = project_geometry_to_feet(polygon_4326, utm_epsg)
    inside_ft = parcel_ft.buffer(-_LINE_NOISE_FT)
    if inside_ft.is_empty:
        inside_ft = parcel_ft
    area = {
        "geometry": json.dumps(_esri_polygon(unproject_from_feet(inside_ft, utm_epsg))),
        "geometryType": "esriGeometryPolygon",
    }
    try:
        features = _districts(source, area)
        if not features:
            return None
        overlays = _overlays(source, area, polygon_4326)
    except (requests.RequestException, ArcGISQueryError, KeyError, ValueError) as exc:
        _LOG.warning("Zoning lookup in %s failed: %s", source.jurisdiction.name, exc)
        raise ZoningUnavailableError from exc

    zoned = unary_union(
        [
            make_valid(project_geometry_to_feet(shape(f["geometry"]), utm_epsg)).intersection(
                inside_ft
            )
            for f in features
        ]
    )
    districts = {d.label: d for d in (_district(source, f["properties"]) for f in features)}
    return ZoningLookup(
        source_id=source.id,
        districts=sorted(districts.values(), key=lambda d: d.label),
        overlays=overlays,
        fully_covered=zoned.area >= inside_ft.area * _FULL_COVERAGE,
    )


def load_source(source_id: int) -> ZoningSource | None:
    return _read(
        select(ZoningSource)
        .options(joinedload(ZoningSource.jurisdiction))
        .where(ZoningSource.id == source_id)
    )


def load_rules(source: ZoningSource, code: str) -> ZoningDistrict | None:
    """The rules for exactly this code. Rules without a section, link and date are never used."""
    return _read(
        select(ZoningDistrict).where(
            ZoningDistrict.jurisdiction_id == source.jurisdiction_id,
            ZoningDistrict.code == code,
            ZoningDistrict.source_ordinance_section.is_not(None),
            ZoningDistrict.source_url.is_not(None),
            ZoningDistrict.last_verified_date.is_not(None),
        )
    )


def _source_at(polygon_4326: Polygon) -> ZoningSource | None:
    inside = polygon_4326.representative_point()
    point = func.ST_SetSRID(func.ST_MakePoint(inside.x, inside.y), 4326)
    return _read(
        select(ZoningSource)
        .options(joinedload(ZoningSource.jurisdiction))
        .where(func.ST_Covers(ZoningSource.coverage, point))
        .limit(1)
    )


def _read[T](query: Select[tuple[T]]) -> T | None:
    engine = get_engine()
    if engine is None:
        return None
    try:
        with Session(engine, expire_on_commit=False) as session:
            return session.scalar(query)
    except SQLAlchemyError as exc:
        _LOG.warning("Zoning tables could not be read: %s", exc)
        raise ZoningUnavailableError from exc


def _districts(source: ZoningSource, area: dict[str, str]) -> list[dict]:
    return request_arcgis(
        f"{source.districts_url}/query",
        {
            **area,
            "inSR": "4326",
            "outSR": "4326",
            "spatialRel": "esriSpatialRelIntersects",
            "outFields": ",".join(source.field_map.values()),
            "returnGeometry": "true",
            "f": "geojson",
        },
    )["features"]


def _overlays(
    source: ZoningSource, area: dict[str, str], polygon_4326: Polygon
) -> list[FoundOverlay]:
    """One request for every overlay layer."""
    results = request_arcgis(
        f"{source.overlays_url}/identify",
        {
            **area,
            "sr": "4326",
            "layers": f"all:{','.join(source.overlays)}",
            "tolerance": "0",
            # Required, but only matters for a tolerance in pixels.
            "mapExtent": ",".join(str(v) for v in polygon_4326.bounds),
            "imageDisplay": "400,400,96",
            "returnGeometry": "false",
            "f": "json",
        },
    )["results"]
    found = {
        FoundOverlay(r["layerId"], _text(r["attributes"].get(source.overlay_name_field)))
        for r in results
    }
    return sorted(found, key=lambda o: (o.layer_id, o.name or ""))


def _district(source: ZoningSource, properties: dict) -> FoundDistrict:
    def value(key: str) -> str | None:
        return _text(properties[source.field_map[key]])

    code = value("code")
    if code is None:
        raise ValueError("A district has no code")
    link = value("conditions_url")
    return FoundDistrict(
        code=code,
        label=value("label") or code,
        conditional=value("conditional") is not None,
        conditions_url=link if link and link.startswith("https://") else None,
    )


def _text(value: str | None) -> str | None:
    """ArcGIS writes a missing value as null, blanks or the word Null."""
    text = (value or "").strip()
    return None if text in ("", "Null") else text


def _esri_polygon(geometry: Polygon) -> dict:
    shapes = mapping(geometry)
    polygons = (
        [shapes["coordinates"]] if shapes["type"] == "Polygon" else list(shapes["coordinates"])
    )
    return {
        "rings": [ring for polygon in polygons for ring in polygon],
        "spatialReference": {"wkid": 4326},
    }
