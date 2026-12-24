"""Builds zipped shapefiles the way GIS desktop tools export them."""

import io
import zipfile
from pathlib import Path

import fiona
from pyproj import Transformer
from shapely.geometry import mapping
from shapely.geometry.base import BaseGeometry
from shapely.ops import transform


def zipped_shapefile(
    directory: Path,
    *geometries_4326: BaseGeometry,
    crs: str = "EPSG:4326",
    omit: tuple[str, ...] = (),
    folder: str = "",
) -> bytes:
    """Write the geometries in the given CRS and zip them, leaving out any omitted extension."""
    to_crs = Transformer.from_crs("EPSG:4326", crs, always_xy=True).transform
    schema = {"geometry": geometries_4326[0].geom_type, "properties": {"PROP_ID": "str"}}
    with fiona.open(
        directory / "parcel.shp", "w", driver="ESRI Shapefile", crs=crs, schema=schema
    ) as shp:
        for i, geometry in enumerate(geometries_4326):
            projected = mapping(transform(to_crs, geometry))
            shp.write({"geometry": projected, "properties": {"PROP_ID": f"R{i}"}})

    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w") as archive:
        for path in directory.glob("parcel.*"):
            if path.suffix not in omit:
                archive.write(path, f"{folder}{path.name}")
    return buffer.getvalue()
