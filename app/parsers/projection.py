from functools import lru_cache

from pyproj import Transformer
from shapely.affinity import scale
from shapely.geometry import Polygon
from shapely.geometry.base import BaseGeometry
from shapely.ops import transform

_M_TO_FT = 3.28083989501


def get_utm_epsg(lon: float, lat: float) -> str:
    """Return the EPSG code for the UTM zone covering this point."""
    zone = int((lon + 180) / 6) + 1
    epsg_base = 32600 if lat >= 0 else 32700
    return f"EPSG:{epsg_base + zone}"


def project_to_feet(polygon_4326: Polygon) -> Polygon:
    """Project a WGS84 polygon to feet in the UTM zone it lies in, ready for the engine."""
    centroid = polygon_4326.centroid
    return project_geometry_to_feet(polygon_4326, get_utm_epsg(centroid.x, centroid.y))


def project_geometry_to_feet[G: BaseGeometry](geometry_4326: G, utm_epsg: str) -> G:
    """Project any WGS84 geometry to feet in the given UTM zone."""
    geometry_m = transform(_from_wgs84(utm_epsg).transform, geometry_4326)
    return scale(geometry_m, _M_TO_FT, _M_TO_FT, origin=(0, 0))


def unproject_from_feet(geometry_ft: BaseGeometry, utm_epsg: str) -> BaseGeometry:
    """Inverse of project_geometry_to_feet: scale feet back to UTM meters, then transform to WGS84."""
    geometry_m = scale(geometry_ft, 1.0 / _M_TO_FT, 1.0 / _M_TO_FT, origin=(0, 0))
    return transform(_to_wgs84(utm_epsg).transform, geometry_m)


@lru_cache(maxsize=16)
def _to_wgs84(utm_epsg: str) -> Transformer:
    return Transformer.from_crs(utm_epsg, "EPSG:4326", always_xy=True)


@lru_cache(maxsize=16)
def _from_wgs84(utm_epsg: str) -> Transformer:
    return Transformer.from_crs("EPSG:4326", utm_epsg, always_xy=True)
