from collections.abc import Iterator

from shapely.errors import ShapelyError
from shapely.geometry import Polygon, shape
from shapely.geometry.base import BaseGeometry

from app.parsers.parcel_polygon import single_parcel


def parse_geojson(data: dict) -> Polygon:
    """Read the one parcel in a GeoJSON FeatureCollection, Feature, or bare polygon."""
    try:
        return single_parcel(list(_geometries(data)))
    except (TypeError, IndexError, KeyError, AttributeError, ShapelyError) as exc:
        raise ValueError("The GeoJSON is malformed.") from exc


def _geometries(data: dict) -> Iterator[BaseGeometry]:
    match data.get("type"):
        case "FeatureCollection":
            for feature in data["features"]:
                yield from _geometries(feature)
        case "Feature":
            if data.get("geometry"):
                yield shape(data["geometry"])
        case "Polygon" | "MultiPolygon":
            yield shape(data)
        case other:
            raise ValueError(f"Unrecognised GeoJSON type {other!r}")
