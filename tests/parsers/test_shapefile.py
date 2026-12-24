"""Tests for the zipped shapefile parser, using real shapefiles written by fiona."""

import io
import zipfile

import pytest
from shapely.geometry import Point, Polygon, box

from app.parsers.shapefile import parse_shapefile_zip
from tests.fixtures.shapefiles import zipped_shapefile

_PARCEL = Polygon(
    [(-97.8800, 29.9900), (-97.8793, 29.9901), (-97.8792, 29.9908), (-97.88, 29.9908)]
)
_NEIGHBOR = box(-97.8790, 29.9900, -97.8785, 29.9908)
_ONE_FOOT_DEG = 2.7e-6


def _assert_same_place(result: Polygon) -> None:
    assert result.hausdorff_distance(_PARCEL) < _ONE_FOOT_DEG


def test_parse_shapefile_wgs84_returns_polygon(tmp_path):
    _assert_same_place(parse_shapefile_zip(zipped_shapefile(tmp_path, _PARCEL)))


@pytest.mark.parametrize(
    "crs",
    ["EPSG:2278", "EPSG:4269", "EPSG:32614", "EPSG:3857"],
    ids=["texas_state_plane_feet", "nad83", "utm_meters", "web_mercator"],
)
def test_parse_shapefile_other_crs_is_converted_to_wgs84(tmp_path, crs):
    _assert_same_place(parse_shapefile_zip(zipped_shapefile(tmp_path, _PARCEL, crs=crs)))


def test_parse_shapefile_inside_folder_is_found(tmp_path):
    data = zipped_shapefile(tmp_path, _PARCEL, folder="export/parcels/")
    _assert_same_place(parse_shapefile_zip(data))


def test_parse_shapefile_ignores_mac_metadata(tmp_path):
    buffer = io.BytesIO(zipped_shapefile(tmp_path, _PARCEL))
    with zipfile.ZipFile(buffer, "a") as archive:
        archive.writestr("__MACOSX/._parcel.shp", b"finder metadata")
    _assert_same_place(parse_shapefile_zip(buffer.getvalue()))


def test_parse_shapefile_missing_prj_raises(tmp_path):
    with pytest.raises(ValueError, match=r"\.prj"):
        parse_shapefile_zip(zipped_shapefile(tmp_path, _PARCEL, omit=(".prj",)))


def test_parse_shapefile_missing_shx_raises(tmp_path):
    with pytest.raises(ValueError, match=r"\.shx"):
        parse_shapefile_zip(zipped_shapefile(tmp_path, _PARCEL, omit=(".shx",)))


def test_parse_shapefile_several_parcels_raises(tmp_path):
    with pytest.raises(ValueError, match="2 separate polygons"):
        parse_shapefile_zip(zipped_shapefile(tmp_path, _PARCEL, _NEIGHBOR))


def test_parse_shapefile_points_raises(tmp_path):
    with pytest.raises(ValueError, match="No polygon"):
        parse_shapefile_zip(zipped_shapefile(tmp_path, Point(-97.88, 29.99)))


def test_parse_shapefile_two_shapefiles_raises(tmp_path):
    buffer = io.BytesIO(zipped_shapefile(tmp_path, _PARCEL))
    with zipfile.ZipFile(buffer, "a") as archive:
        archive.writestr("other.shp", b"")
    with pytest.raises(ValueError, match="more than one"):
        parse_shapefile_zip(buffer.getvalue())


def test_parse_shapefile_zip_without_shp_raises():
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w") as archive:
        archive.writestr("readme.txt", "hello")
    with pytest.raises(ValueError, match=r"no \.shp"):
        parse_shapefile_zip(buffer.getvalue())


def test_parse_shapefile_not_a_zip_raises():
    with pytest.raises(ValueError, match="not a zip"):
        parse_shapefile_zip(b"nope")


def test_parse_shapefile_corrupt_contents_raises():
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w") as archive:
        for ext in (".shp", ".shx", ".dbf", ".prj"):
            archive.writestr(f"parcel{ext}", b"garbage")
    with pytest.raises(ValueError, match="could not be read"):
        parse_shapefile_zip(buffer.getvalue())


def test_parse_shapefile_zip_that_expands_too_much_raises(tmp_path):
    buffer = io.BytesIO(zipped_shapefile(tmp_path, _PARCEL))
    with zipfile.ZipFile(buffer, "a", zipfile.ZIP_DEFLATED) as archive:
        archive.writestr("padding.bin", b"0" * 21_000_000)
    with pytest.raises(ValueError, match="too large"):
        parse_shapefile_zip(buffer.getvalue())
