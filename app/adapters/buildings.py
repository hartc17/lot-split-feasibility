"""Building footprint fetcher.

Primary source: Microsoft Global ML Building Footprints (quadkey-indexed tiles).
Second source: OSM Overpass API with building=* filter.
Microsoft misses recent construction and OSM misses unmapped areas, so a parcel only
counts as having no buildings when both sources agree.
Returns WGS84 Shapely Polygons clipped to the parcel.
"""

from __future__ import annotations

import csv
import gzip
import io
import json
import logging
import re
import tempfile
import threading
import zlib
from array import array
from collections import defaultdict
from dataclasses import dataclass
from enum import StrEnum
from functools import lru_cache
from typing import BinaryIO

import numpy as np
import requests
from shapely import make_valid
from shapely.geometry import Polygon, shape
from shapely.geometry.base import BaseGeometry
from urllib3.exceptions import HTTPError

from app.parsers.quadkey import bbox_to_quadkeys

_LOG = logging.getLogger(__name__)

_MICROSOFT_INDEX_URL = (
    "https://minedbuildings.z5.web.core.windows.net/global-buildings/dataset-links.csv"
)
_OVERPASS_URL = "https://overpass-api.de/api/interpreter"
# Overpass answers HTTP 406 to the default python-requests User-Agent.
_HEADERS = {"User-Agent": "lot-split-feasibility"}
_TILE_ZOOM = 9
_MICROSOFT_TIMEOUT = 20  # seconds
_OVERPASS_TIMEOUT = 10  # seconds

# Tiles are filtered on one vertex per building, so the search box must be wider than the
# parcel by at least the size of a large building. 0.005 degrees is roughly 500 m.
_SEARCH_MARGIN_DEG = 0.005
_FIRST_VERTEX = re.compile(rb'"coordinates":\s*\[\[\[\s*(-?[\d.]+),\s*(-?[\d.]+)')

# Parcels uploaded together usually share a tile; the lock makes them share one download too.
_MICROSOFT_LOCK = threading.Lock()


class FootprintSource(StrEnum):
    MICROSOFT = "microsoft_global_ml"
    OSM = "osm_overpass"
    BOTH = "microsoft_global_ml_and_osm_overpass"
    NONE = "none"


@dataclass(frozen=True)
class FootprintResult:
    footprints: list[Polygon]
    source: FootprintSource

    @property
    def data_gap(self) -> bool:
        return self.source is FootprintSource.NONE


@dataclass(frozen=True)
class _Tile:
    """Buildings stay on disk, because a dense tile can be larger than the server's memory."""

    features: BinaryIO  # one GeoJSON feature per line; deleted when the tile leaves the cache
    offsets: np.ndarray  # where each feature starts
    first_vertices: np.ndarray


@lru_cache(maxsize=1)
def _microsoft_index() -> dict[str, list[str]]:
    """Map each quadkey to its tile URLs (tiles on a border have one per country)."""
    resp = requests.get(_MICROSOFT_INDEX_URL, headers=_HEADERS, timeout=_MICROSOFT_TIMEOUT)
    resp.raise_for_status()
    urls: dict[str, list[str]] = defaultdict(list)
    for row in csv.DictReader(io.StringIO(resp.content.decode("utf-8"))):
        urls[row["QuadKey"]].append(row["Url"])
    return dict(urls)


@lru_cache(maxsize=2)
def _microsoft_tile(quadkey: str) -> _Tile:
    urls = _microsoft_index()[quadkey]
    features = tempfile.TemporaryFile()
    offsets = array("q")
    first_vertices = array("d")
    position = 0
    for url in urls:
        with requests.get(url, headers=_HEADERS, timeout=_MICROSOFT_TIMEOUT, stream=True) as resp:
            resp.raise_for_status()
            for line in gzip.GzipFile(fileobj=resp.raw):
                if match := _FIRST_VERTEX.search(line):
                    offsets.append(position)
                    first_vertices.extend(map(float, match.groups()))
                    position += features.write(line.rstrip() + b"\n")
    return _Tile(features, np.array(offsets), np.array(first_vertices).reshape(-1, 2))


def _features_near(tile: _Tile, parcel: BaseGeometry) -> list[Polygon]:
    min_lon, min_lat, max_lon, max_lat = parcel.bounds
    lon, lat = tile.first_vertices.T
    near = (
        (lon >= min_lon - _SEARCH_MARGIN_DEG)
        & (lon <= max_lon + _SEARCH_MARGIN_DEG)
        & (lat >= min_lat - _SEARCH_MARGIN_DEG)
        & (lat <= max_lat + _SEARCH_MARGIN_DEG)
    )
    buildings = []
    for offset in tile.offsets[near]:
        tile.features.seek(offset)
        buildings.append(shape(json.loads(tile.features.readline())["geometry"]))
    return buildings


def _clip_to_parcel(buildings: list[Polygon], parcel: BaseGeometry) -> list[Polygon]:
    clipped: list[Polygon] = []
    for building in buildings:
        overlap = make_valid(building).intersection(parcel)
        parts = getattr(overlap, "geoms", [overlap])
        clipped.extend(p for p in parts if isinstance(p, Polygon) and p.area > 0)
    return clipped


def _fetch_microsoft(parcel: BaseGeometry) -> list[Polygon] | None:
    """Return None unless every tile under the parcel loaded, so no area is silently skipped."""
    buildings: list[Polygon] = []
    try:
        with _MICROSOFT_LOCK:
            for quadkey in bbox_to_quadkeys(*parcel.bounds, _TILE_ZOOM):
                buildings.extend(_features_near(_microsoft_tile(quadkey), parcel))
    except KeyError as exc:
        _LOG.warning("Microsoft has no building tile for quadkey %s", exc)
        return None
    except (requests.RequestException, HTTPError, gzip.BadGzipFile, EOFError, zlib.error) as exc:
        _LOG.warning("Microsoft footprint fetch failed: %s", exc)
        return None
    return _clip_to_parcel(buildings, parcel)


def _fetch_overpass(parcel: BaseGeometry) -> list[Polygon] | None:
    """Query OSM Overpass for buildings within the parcel bbox. Returns None on failure."""
    west, south, east, north = parcel.bounds
    query = f'[out:json][timeout:{_OVERPASS_TIMEOUT}];way["building"]({south},{west},{north},{east});out geom;'
    try:
        resp = requests.post(
            _OVERPASS_URL,
            data={"data": query},
            headers=_HEADERS,
            timeout=_OVERPASS_TIMEOUT,
        )
        resp.raise_for_status()
        body = resp.json()
        elements = body["elements"]
    except (requests.RequestException, KeyError) as exc:
        _LOG.warning("Overpass footprint fetch failed: %s", exc)
        return None
    if "remark" in body:
        # A query that ran out of time or memory is sent as a normal answer with buildings missing.
        _LOG.warning("Overpass footprint fetch was incomplete: %s", body["remark"])
        return None

    outlines = [[(node["lon"], node["lat"]) for node in way["geometry"]] for way in elements]
    return _clip_to_parcel([Polygon(ring) for ring in outlines if len(ring) >= 4], parcel)


def fetch_footprints(parcel_wgs84: BaseGeometry) -> FootprintResult:
    """Return the buildings on a parcel, clipped to it, and where they came from."""
    microsoft = _fetch_microsoft(parcel_wgs84)
    if microsoft:
        return FootprintResult(microsoft, FootprintSource.MICROSOFT)
    osm = _fetch_overpass(parcel_wgs84)
    if osm:
        return FootprintResult(osm, FootprintSource.OSM)
    both_agree_empty = microsoft is not None and osm is not None
    return FootprintResult([], FootprintSource.BOTH if both_agree_empty else FootprintSource.NONE)
