"""Bing Maps quadkey utilities (pure math, no I/O)."""

from __future__ import annotations

import math


def _lat_lon_to_tile_xy(lat: float, lon: float, zoom: int) -> tuple[int, int]:
    lat = max(-85.05112878, min(85.05112878, lat))
    lon = max(-180.0, min(180.0, lon))

    sin_lat = math.sin(lat * math.pi / 180.0)
    x_norm = (lon + 180.0) / 360.0
    y_norm = 0.5 - math.log((1.0 + sin_lat) / (1.0 - sin_lat)) / (4.0 * math.pi)

    map_size = 1 << zoom  # 2^zoom
    tile_x = int(x_norm * map_size)
    tile_y = int(y_norm * map_size)
    tile_x = max(0, min(map_size - 1, tile_x))
    tile_y = max(0, min(map_size - 1, tile_y))
    return tile_x, tile_y


def _tile_xy_to_quadkey(tile_x: int, tile_y: int, zoom: int) -> str:
    digits = []
    for i in range(zoom, 0, -1):
        digit = 0
        mask = 1 << (i - 1)
        if tile_x & mask:
            digit += 1
        if tile_y & mask:
            digit += 2
        digits.append(str(digit))
    return "".join(digits)


def _quadkey_to_tile_xy(quadkey: str) -> tuple[int, int, int]:
    zoom = len(quadkey)
    tile_x = tile_y = 0
    for i, ch in enumerate(quadkey):
        mask = 1 << (zoom - 1 - i)
        digit = int(ch)
        if digit & 1:
            tile_x |= mask
        if digit & 2:
            tile_y |= mask
    return tile_x, tile_y, zoom


def lat_lon_to_quadkey(lat: float, lon: float, zoom: int) -> str:
    """Return the quadkey string for the tile containing (lat, lon) at the given zoom."""
    tile_x, tile_y = _lat_lon_to_tile_xy(lat, lon, zoom)
    return _tile_xy_to_quadkey(tile_x, tile_y, zoom)


def bbox_to_quadkeys(
    min_lon: float,
    min_lat: float,
    max_lon: float,
    max_lat: float,
    zoom: int,
) -> list[str]:
    """Return all quadkeys at the given zoom that intersect the bounding box."""
    x_min, y_max = _lat_lon_to_tile_xy(min_lat, min_lon, zoom)
    x_max, y_min = _lat_lon_to_tile_xy(max_lat, max_lon, zoom)

    keys = []
    for tx in range(x_min, x_max + 1):
        for ty in range(y_min, y_max + 1):
            keys.append(_tile_xy_to_quadkey(tx, ty, zoom))
    return keys


def quadkey_to_tile_bbox(quadkey: str) -> tuple[float, float, float, float]:
    """Return (min_lon, min_lat, max_lon, max_lat) in WGS84 for the given quadkey tile."""
    tile_x, tile_y, zoom = _quadkey_to_tile_xy(quadkey)
    map_size = 1 << zoom

    min_lon = tile_x / map_size * 360.0 - 180.0
    max_lon = (tile_x + 1) / map_size * 360.0 - 180.0

    n_max = math.pi - 2.0 * math.pi * tile_y / map_size
    n_min = math.pi - 2.0 * math.pi * (tile_y + 1) / map_size
    max_lat = math.degrees(math.atan(math.sinh(n_max)))
    min_lat = math.degrees(math.atan(math.sinh(n_min)))

    return (min_lon, min_lat, max_lon, max_lat)
