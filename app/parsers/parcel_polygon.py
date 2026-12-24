"""The shared rule for turning uploaded geometry into one usable parcel polygon."""

from collections.abc import Iterable, Iterator

from shapely import count_coordinates, force_2d
from shapely.geometry import Polygon
from shapely.geometry.base import BaseGeometry
from shapely.validation import explain_validity

_MAX_POINTS = 1_000
_MAX_SPAN_DEG = 0.1  # about 10 km


def single_parcel(geometries: Iterable[BaseGeometry]) -> Polygon:
    """Return the one WGS84 polygon in an upload.

    Raises ValueError when the parcel is unclear, because guessing would screen the wrong land.
    """
    polygons = [force_2d(p) for geometry in geometries for p in _polygons(geometry)]
    if not polygons:
        raise ValueError("No polygon found. Upload the parcel boundary as a polygon.")
    if len(polygons) > 1:
        raise ValueError(
            f"Found {len(polygons)} separate polygons. Upload one parcel per file, as one polygon."
        )

    (parcel,) = polygons
    min_lon, min_lat, max_lon, max_lat = parcel.bounds
    if not (-180 <= min_lon and max_lon <= 180 and -90 <= min_lat and max_lat <= 90):
        raise ValueError("Coordinates must be longitude and latitude (WGS84).")
    if max_lon - min_lon > _MAX_SPAN_DEG or max_lat - min_lat > _MAX_SPAN_DEG:
        raise ValueError("The shape is too large to be a single parcel.")
    if count_coordinates(parcel) > _MAX_POINTS:
        raise ValueError(
            f"The parcel boundary has more than {_MAX_POINTS:,} points. Simplify it and try again."
        )
    if not parcel.is_valid:
        problem = explain_validity(parcel)
        if problem.startswith("Self-intersection"):
            raise ValueError("The parcel boundary crosses itself. Fix the shape and try again.")
        raise ValueError(f"The parcel boundary is not valid: {problem}.")
    return parcel


def _polygons(geometry: BaseGeometry) -> Iterator[Polygon]:
    if isinstance(geometry, Polygon):
        if not geometry.is_empty:
            yield geometry
        return
    for part in getattr(geometry, "geoms", ()):
        yield from _polygons(part)
