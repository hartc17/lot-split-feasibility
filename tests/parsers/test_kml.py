"""Tests for KML parser."""

import pytest
from shapely.geometry import Polygon

from app.parsers.kml import parse_kml

# Minimal valid KML with a polygon placemark
_KML_VALID = b"""<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
  <Document>
    <Placemark>
      <name>Test Parcel</name>
      <Polygon>
        <outerBoundaryIs>
          <LinearRing>
            <coordinates>
              -97.8800,29.9900,0
              -97.8793,29.9900,0
              -97.8793,29.9908,0
              -97.8800,29.9908,0
              -97.8800,29.9900,0
            </coordinates>
          </LinearRing>
        </outerBoundaryIs>
      </Polygon>
    </Placemark>
  </Document>
</kml>"""

# KML with no geometry
_KML_NO_GEOM = b"""<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
  <Document>
    <Placemark>
      <name>Empty</name>
    </Placemark>
  </Document>
</kml>"""


def test_parse_valid_kml():
    result = parse_kml(_KML_VALID)
    assert isinstance(result, Polygon)
    assert result.is_valid


def test_parse_kml_no_geometry_raises():
    with pytest.raises(ValueError, match="No polygon"):
        parse_kml(_KML_NO_GEOM)


def test_parse_kml_two_placemarks_raises():
    placemark = _KML_VALID[_KML_VALID.index(b"<Placemark>") : _KML_VALID.index(b"</Document>")]
    with pytest.raises(ValueError, match="2 separate polygons"):
        parse_kml(_KML_VALID.replace(placemark, placemark * 2))


def test_parse_kml_multigeometry_with_one_polygon_is_accepted():
    kml = _KML_VALID.replace(b"<Polygon>", b"<MultiGeometry><Polygon>").replace(
        b"</Polygon>", b"</Polygon></MultiGeometry>"
    )
    assert isinstance(parse_kml(kml), Polygon)


def test_parse_kml_not_xml_raises():
    with pytest.raises(ValueError, match="Could not parse KML"):
        parse_kml(b"not xml")


def test_parse_kml_empty_bytes_raises():
    with pytest.raises(ValueError):
        parse_kml(b"")
