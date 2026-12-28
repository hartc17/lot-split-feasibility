"""Tests for the buildings adapter (HTTP mocked, geometry logic real)."""

import gzip
import io
import json
import tracemalloc
from collections.abc import Callable
from unittest.mock import MagicMock

import pytest
import requests
from shapely.geometry import Polygon, box, mapping

from app.adapters import buildings
from app.adapters.buildings import FootprintSource, fetch_footprints
from app.parsers.quadkey import lat_lon_to_quadkey

_PARCEL = box(-97.744, 30.267, -97.743, 30.268)
_INSIDE = box(-97.7438, 30.2672, -97.7432, 30.2677)
_STRADDLING = box(-97.7445, 30.2672, -97.7435, 30.2677)
_NEXT_DOOR = box(-97.7429, 30.2672, -97.7425, 30.2677)
_FAR_AWAY = box(-97.70, 30.30, -97.6995, 30.3005)

_QUADKEY = lat_lon_to_quadkey(30.2675, -97.7435, 9)
_TILE_URL = "https://tiles.example/kyle.csv.gz"


def _tile(*footprints: Polygon) -> bytes:
    features = [{"type": "Feature", "properties": {}, "geometry": mapping(f)} for f in footprints]
    return gzip.compress("\n".join(json.dumps(f) for f in features).encode())


def _index(quadkey: str = _QUADKEY, *urls: str) -> bytes:
    rows = [f"UnitedStates,{quadkey},{url},1MB,2026-02-23" for url in urls or (_TILE_URL,)]
    return "\n".join(["Location,QuadKey,Url,Size,UploadDate", *rows]).encode()


def _overpass(*footprints: Polygon) -> dict:
    return {
        "elements": [
            {
                "type": "way",
                "geometry": [{"lon": x, "lat": y} for x, y in footprint.exterior.coords],
            }
            for footprint in footprints
        ]
    }


@pytest.fixture(autouse=True)
def clear_caches() -> None:
    buildings._microsoft_index.cache_clear()
    buildings._microsoft_tile.cache_clear()


@pytest.fixture
def serve(mocker) -> Callable[..., tuple[MagicMock, MagicMock]]:
    """Serve the given bodies by URL; any URL left out answers with a server error."""

    def _serve(
        pages: dict[str, bytes], overpass: dict | None = None
    ) -> tuple[MagicMock, MagicMock]:
        def get(url: str, **_: object) -> MagicMock:
            resp = MagicMock(content=pages.get(url), raw=io.BytesIO(pages.get(url, b"")))
            resp.__enter__.return_value = resp
            if url not in pages:
                resp.raise_for_status.side_effect = requests.HTTPError("500")
            return resp

        post_resp = MagicMock()
        post_resp.json.return_value = overpass
        if overpass is None:
            post_resp.raise_for_status.side_effect = requests.HTTPError("500")
        return (
            mocker.patch("app.adapters.buildings.requests.get", side_effect=get),
            mocker.patch("app.adapters.buildings.requests.post", return_value=post_resp),
        )

    return _serve


def test_fetch_footprints_returns_only_buildings_on_the_parcel(serve):
    serve(
        {
            buildings._MICROSOFT_INDEX_URL: _index(),
            _TILE_URL: _tile(_INSIDE, _NEXT_DOOR, _FAR_AWAY),
        }
    )
    result = fetch_footprints(_PARCEL)
    assert result.source is FootprintSource.MICROSOFT
    assert result.data_gap is False
    assert len(result.footprints) == 1
    assert result.footprints[0].equals(_INSIDE)


def test_fetch_footprints_building_across_boundary_is_clipped(serve):
    serve({buildings._MICROSOFT_INDEX_URL: _index(), _TILE_URL: _tile(_STRADDLING)})
    (footprint,) = fetch_footprints(_PARCEL).footprints
    assert footprint.equals(_STRADDLING.intersection(_PARCEL))


def test_fetch_footprints_building_cut_in_two_keeps_both_parts(serve):
    u_shaped = _PARCEL.difference(box(-97.7437, 30.2673, -97.7433, 30.2681))
    crossing = box(-97.7439, 30.2675, -97.7431, 30.2678)
    serve({buildings._MICROSOFT_INDEX_URL: _index(), _TILE_URL: _tile(crossing)})
    assert len(fetch_footprints(u_shaped).footprints) == 2


def test_fetch_footprints_border_tile_reads_every_country(serve):
    other_url = "https://tiles.example/mexico.csv.gz"
    serve(
        {
            buildings._MICROSOFT_INDEX_URL: _index(_QUADKEY, _TILE_URL, other_url),
            _TILE_URL: _tile(_FAR_AWAY),
            other_url: _tile(_INSIDE),
        }
    )
    assert len(fetch_footprints(_PARCEL).footprints) == 1


def test_fetch_footprints_second_parcel_reuses_tile(serve):
    get, _ = serve({buildings._MICROSOFT_INDEX_URL: _index(), _TILE_URL: _tile(_INSIDE)})
    fetch_footprints(_PARCEL)
    fetch_footprints(_PARCEL)
    assert get.call_count == 2


def test_fetch_footprints_large_tile_is_not_held_in_memory(serve):
    tile = _tile(*[_FAR_AWAY] * 20_000, _INSIDE)
    serve({buildings._MICROSOFT_INDEX_URL: _index(), _TILE_URL: tile})
    tracemalloc.start()
    result = fetch_footprints(_PARCEL)
    _, peak = tracemalloc.get_traced_memory()
    tracemalloc.stop()
    assert len(result.footprints) == 1
    assert peak < len(gzip.decompress(tile)) / 2


def test_fetch_footprints_both_sources_empty_confirms_no_buildings(serve):
    serve(
        {buildings._MICROSOFT_INDEX_URL: _index(), _TILE_URL: _tile(_NEXT_DOOR)},
        _overpass(_NEXT_DOOR),
    )
    result = fetch_footprints(_PARCEL)
    assert result.footprints == []
    assert result.source is FootprintSource.BOTH
    assert result.data_gap is False


def test_fetch_footprints_building_missing_from_microsoft_is_found_in_osm(serve):
    serve({buildings._MICROSOFT_INDEX_URL: _index(), _TILE_URL: _tile()}, _overpass(_INSIDE))
    result = fetch_footprints(_PARCEL)
    assert result.source is FootprintSource.OSM
    assert len(result.footprints) == 1


def test_fetch_footprints_microsoft_empty_and_osm_down_is_a_data_gap(serve):
    serve({buildings._MICROSOFT_INDEX_URL: _index(), _TILE_URL: _tile()})
    assert fetch_footprints(_PARCEL).data_gap is True


def test_fetch_footprints_osm_query_that_timed_out_is_a_data_gap(serve):
    # Overpass sends this with HTTP status 200.
    timed_out = {"elements": [], "remark": "runtime error: Query timed out"}
    serve({buildings._MICROSOFT_INDEX_URL: _index(), _TILE_URL: _tile()}, timed_out)
    assert fetch_footprints(_PARCEL).data_gap


def test_fetch_footprints_microsoft_down_and_osm_empty_is_a_data_gap(serve):
    serve({}, _overpass())
    assert fetch_footprints(_PARCEL).data_gap is True


@pytest.mark.parametrize(
    "pages",
    [
        {},
        {buildings._MICROSOFT_INDEX_URL: _index()},
        {buildings._MICROSOFT_INDEX_URL: _index("000000000")},
        {buildings._MICROSOFT_INDEX_URL: _index(), _TILE_URL: b"not gzip"},
        {buildings._MICROSOFT_INDEX_URL: _index(), _TILE_URL: _tile(_INSIDE)[:-20]},
    ],
    ids=["index_down", "tile_down", "area_not_covered", "corrupt_tile", "truncated_tile"],
)
def test_fetch_footprints_microsoft_unavailable_uses_osm(serve, pages):
    serve(pages, _overpass(_INSIDE, _NEXT_DOOR))
    result = fetch_footprints(_PARCEL)
    assert result.source is FootprintSource.OSM
    assert len(result.footprints) == 1


def test_fetch_footprints_microsoft_recovers_after_failure(serve):
    serve({}, _overpass())
    fetch_footprints(_PARCEL)
    serve({buildings._MICROSOFT_INDEX_URL: _index(), _TILE_URL: _tile(_INSIDE)})
    assert fetch_footprints(_PARCEL).source is FootprintSource.MICROSOFT


def test_fetch_footprints_overpass_request_identifies_the_app(serve):
    _, post = serve({}, _overpass())
    fetch_footprints(_PARCEL)
    assert "python-requests" not in post.call_args.kwargs["headers"]["User-Agent"]


def test_fetch_footprints_both_sources_fail_returns_data_gap(serve):
    serve({})
    result = fetch_footprints(_PARCEL)
    assert result.data_gap is True
    assert result.footprints == []
