"""Building footprint fetcher.

Primary source: Microsoft Global ML Building Footprints (quadkey-indexed tiles).
Fallback: OSM Overpass API with building=* filter.
Returns WGS84 Shapely Polygons clipped to the parcel.
"""

from __future__ import annotations

import gzip
import json
import logging
from functools import lru_cache

import requests
from shapely.geometry import Polygon, shape
from shapely.geometry.base import BaseGeometry

from app.parsers.quadkey import bbox_to_quadkeys

_LOG = logging.getLogger(__name__)

_MICROSOFT_URL = (
    "https://minedbuildings.blob.core.windows.net/global-buildings/{quadkey}.geojsonl.gz"
)
_OVERPASS_URL = "https://overpass-api.de/api/interpreter"
_TILE_ZOOM = 9
_REQUEST_TIMEOUT = 20  # seconds


@lru_cache(maxsize=16)
def _fetch_microsoft_tile(quadkey: str) -> bytes | None:
    """Fetch and cache a compressed tile from Microsoft. Returns None on failure."""
    url = _MICROSOFT_URL.format(quadkey=quadkey)
    try:
        resp = requests.get(url, timeout=_REQUEST_TIMEOUT)
        if resp.status_code == 200:
            return resp.content
        _LOG.warning("Microsoft tile %s returned HTTP %d", quadkey, resp.status_code)
    except Exception as exc:
        _LOG.warning("Microsoft tile %s fetch failed: %s", quadkey, exc)
    return None


def _parse_microsoft_tile(
    compressed: bytes,
    parcel: Polygon,
) -> list[Polygon]:
    """Decompress a Microsoft tile and return footprints intersecting the parcel."""
    try:
        raw = gzip.decompress(compressed).decode("utf-8")
    except Exception:
        return []

    footprints: list[Polygon] = []
    for line in raw.splitlines():
        line = line.strip()
        if not line:
            continue
        try:
            feature = json.loads(line)
            geom_dict = feature.get("geometry") or feature
            geom: BaseGeometry = shape(geom_dict)
            if not isinstance(geom, Polygon):
                continue
            if geom.intersects(parcel):
                clipped = geom.intersection(parcel)
                if isinstance(clipped, Polygon) and clipped.area > 0:
                    footprints.append(clipped)
        except Exception:
            continue
    return footprints


def _fetch_overpass(parcel: Polygon) -> list[Polygon] | None:
    """Query OSM Overpass for buildings within the parcel bbox. Returns None on failure."""
    bounds = parcel.bounds  # (min_lon, min_lat, max_lon, max_lat)
    south, west, north, east = bounds[1], bounds[0], bounds[3], bounds[2]
    query = (
        f"[out:json][timeout:25];"
        f'(way["building"]({south},{west},{north},{east});'
        f'relation["building"]["type"="multipolygon"]({south},{west},{north},{east}););'
        f"out geom;"
    )
    try:
        resp = requests.post(
            _OVERPASS_URL,
            data={"data": query},
            timeout=_REQUEST_TIMEOUT + 10,
        )
        if resp.status_code != 200:
            return None
        data = resp.json()
    except Exception as exc:
        _LOG.warning("Overpass fetch failed: %s", exc)
        return None

    footprints: list[Polygon] = []
    for element in data.get("elements", []):
        try:
            if element.get("type") == "way":
                coords = [(nd["lon"], nd["lat"]) for nd in element.get("geometry", [])]
                if len(coords) < 4:
                    continue
                geom = Polygon(coords)
            else:
                continue
            if not geom.is_valid:
                geom = geom.buffer(0)
            if geom.intersects(parcel):
                clipped = geom.intersection(parcel)
                if isinstance(clipped, Polygon) and clipped.area > 0:
                    footprints.append(clipped)
        except Exception:
            continue
    return footprints


def fetch_footprints(parcel_wgs84: Polygon) -> tuple[list[Polygon], bool]:
    """Return (footprints, data_gap).

    footprints: list of WGS84 Polygons clipped to parcel_wgs84.
    data_gap: True if no source returned data (engine should proceed without checks).
    """
    bounds = parcel_wgs84.bounds
    quadkeys = bbox_to_quadkeys(bounds[0], bounds[1], bounds[2], bounds[3], _TILE_ZOOM)

    footprints: list[Polygon] = []
    microsoft_ok = False

    for qk in quadkeys:
        tile_bytes = _fetch_microsoft_tile(qk)
        if tile_bytes is not None:
            microsoft_ok = True
            footprints.extend(_parse_microsoft_tile(tile_bytes, parcel_wgs84))

    if microsoft_ok:
        return footprints, False

    overpass_result = _fetch_overpass(parcel_wgs84)
    if overpass_result is not None:
        return overpass_result, False

    return [], True
