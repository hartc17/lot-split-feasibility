import io
import zipfile
from pathlib import PurePosixPath

from fiona.errors import FionaError
from fiona.io import ZipMemoryFile
from pyproj import Transformer
from shapely.geometry import Polygon, shape
from shapely.ops import transform

from app.parsers.parcel_polygon import single_parcel

_MAX_UNZIPPED_BYTES = 20_000_000


def parse_shapefile_zip(zip_bytes: bytes) -> Polygon:
    """Read the one parcel in a zipped shapefile, converted from its own CRS to WGS84."""
    shp_name = _find_shapefile(zip_bytes)
    try:
        with ZipMemoryFile(zip_bytes) as archive, archive.open(shp_name) as collection:
            crs_wkt = collection.crs_wkt
            geometries = [shape(f.geometry) for f in collection if f.geometry is not None]
    except FionaError as exc:
        raise ValueError("The shapefile could not be read. It may be damaged.") from exc

    if not crs_wkt:
        raise ValueError("The .prj file does not name a coordinate system.")
    to_wgs84 = Transformer.from_crs(crs_wkt, "EPSG:4326", always_xy=True)
    return single_parcel(transform(to_wgs84.transform, g) for g in geometries)


def _find_shapefile(zip_bytes: bytes) -> str:
    try:
        with zipfile.ZipFile(io.BytesIO(zip_bytes)) as archive:
            if sum(info.file_size for info in archive.infolist()) > _MAX_UNZIPPED_BYTES:
                raise ValueError("The unzipped shapefile is too large. Upload one parcel per file.")
            # macOS adds a "__MACOSX/._name.shp" twin that is not a shapefile.
            names = [n for n in archive.namelist() if not n.startswith("__MACOSX/")]
    except zipfile.BadZipFile as exc:
        raise ValueError("The file is not a zip archive.") from exc

    shp_names = [n for n in names if n.lower().endswith(".shp")]
    if not shp_names:
        raise ValueError("The zip has no .shp file.")
    if len(shp_names) > 1:
        raise ValueError("The zip has more than one shapefile. Upload one parcel per file.")

    (shp_name,) = shp_names
    present = {n.lower() for n in names}
    missing = [
        ext
        for ext in (".shx", ".dbf", ".prj")
        if str(PurePosixPath(shp_name).with_suffix(ext)).lower() not in present
    ]
    if missing:
        raise ValueError(f"The shapefile is missing its {', '.join(missing)} file.")
    return shp_name
