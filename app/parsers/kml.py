import io
from collections.abc import Iterable, Iterator

from fastkml import KML
from shapely.geometry import Polygon, mapping, shape
from shapely.geometry.base import BaseGeometry

from app.parsers.parcel_polygon import single_parcel


def parse_kml(kml_bytes: bytes) -> Polygon:
    """Read the one parcel polygon in a KML file, such as a Google Earth export."""
    if not kml_bytes:
        raise ValueError("The KML file is empty.")
    try:
        features = KML.parse(io.BytesIO(kml_bytes)).features
    except Exception as exc:
        raise ValueError(f"Could not parse KML: {exc}") from exc
    return single_parcel(_geometries(features))


def _geometries(features: Iterable[object]) -> Iterator[BaseGeometry]:
    for feature in features:
        geometry = getattr(getattr(feature, "kml_geometry", None), "geometry", None)
        if geometry is not None:
            # fastkml returns pygeoif objects, which Shapely can only read as GeoJSON mappings.
            yield shape(mapping(geometry))
        yield from _geometries(getattr(feature, "features", ()))
