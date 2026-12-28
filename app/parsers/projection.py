from functools import lru_cache

from pyproj import Transformer
from shapely.affinity import scale
from shapely.geometry import Polygon
from shapely.geometry.base import BaseGeometry
from shapely.ops import transform

_M_TO_FT = 3.28083989501


def local_crs(polygon_4326: Polygon) -> str:
    """
    A map projection centered on this parcel, in meters.

    A shared grid such as UTM is off by up to 0.04%, so a lot platted at exactly the minimum
    width could measure a hair short.
    """
    center = polygon_4326.centroid
    return f"+proj=tmerc +lat_0={center.y} +lon_0={center.x} +k=1 +ellps=WGS84 +units=m"


def project_to_feet(polygon_4326: Polygon) -> Polygon:
    """Project a WGS84 polygon to feet around its own center, ready for the engine."""
    return project_geometry_to_feet(polygon_4326, local_crs(polygon_4326))


def project_geometry_to_feet[G: BaseGeometry](geometry_4326: G, crs: str) -> G:
    """Project any WGS84 geometry to feet in the given local CRS."""
    geometry_m = transform(_from_wgs84(crs).transform, geometry_4326)
    return scale(geometry_m, _M_TO_FT, _M_TO_FT, origin=(0, 0))


def unproject_from_feet(geometry_ft: BaseGeometry, crs: str) -> BaseGeometry:
    """Inverse of project_geometry_to_feet."""
    geometry_m = scale(geometry_ft, 1.0 / _M_TO_FT, 1.0 / _M_TO_FT, origin=(0, 0))
    return transform(_to_wgs84(crs).transform, geometry_m)


@lru_cache(maxsize=16)
def _to_wgs84(crs: str) -> Transformer:
    return Transformer.from_crs(crs, "EPSG:4326", always_xy=True)


@lru_cache(maxsize=16)
def _from_wgs84(crs: str) -> Transformer:
    return Transformer.from_crs("EPSG:4326", crs, always_xy=True)
