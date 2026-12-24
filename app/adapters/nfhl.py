"""Client for FEMA's National Flood Hazard Layer (NFHL)."""

from collections.abc import Iterator
from dataclasses import dataclass

import requests
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

_FLOOD_HAZARD_ZONES_URL = (
    "https://hazards.fema.gov/arcgis/rest/services/public/NFHL/MapServer/28/query"
)
_PAGE_SIZE = 100
_COORDINATE_DECIMALS = 7  # about 1 cm
_TIMEOUT = 60  # seconds


@dataclass(frozen=True)
class FloodFeature:
    zone: str
    subtype: str | None
    geometry: dict  # GeoJSON, EPSG:4326


def fetch_flood_features(dfirm_id: str) -> Iterator[FloodFeature]:
    """Yield every flood hazard area in one FEMA map (DFIRM ID, usually a county plus "C").

    Raises RuntimeError if FEMA returns fewer areas than it says exist, because a silent gap
    would make flood-prone land look unmapped.
    """
    with _session() as session:
        where = {"where": f"DFIRM_ID='{dfirm_id}'"}
        expected = _query(session, {**where, "returnCountOnly": "true", "f": "json"})["count"]
        received = 0
        page_size = _PAGE_SIZE
        while received < expected:
            request = {
                **where,
                "outFields": "FLD_ZONE,ZONE_SUBTY",
                "outSR": "4326",
                "geometryPrecision": _COORDINATE_DECIMALS,
                "orderByFields": "OBJECTID",
                "resultOffset": received,
                "resultRecordCount": page_size,
                "f": "geojson",
            }
            try:
                page = _query(session, request)["features"]
            except requests.HTTPError:
                # FEMA fails on large responses, and one area can cover most of a county.
                if page_size == 1:
                    raise
                page_size //= 2
                continue
            if not page:
                raise RuntimeError(f"FEMA returned {received} of {expected} areas for {dfirm_id}")
            for feature in page:
                properties = feature["properties"]
                yield FloodFeature(
                    properties["FLD_ZONE"], properties["ZONE_SUBTY"], feature["geometry"]
                )
            received += len(page)
            page_size = _PAGE_SIZE


def _session() -> requests.Session:
    # FEMA often drops connections before answering.
    retry = Retry(total=8, status=0, backoff_factor=0.5, allowed_methods=None)
    session = requests.Session()
    session.headers["User-Agent"] = "lot-split-feasibility"
    session.mount("https://", HTTPAdapter(max_retries=retry))
    return session


def _query(session: requests.Session, data: dict) -> dict:
    resp = session.post(_FLOOD_HAZARD_ZONES_URL, data=data, timeout=_TIMEOUT)
    resp.raise_for_status()
    body = resp.json()
    if "error" in body:
        raise RuntimeError(f"FEMA query failed: {body['error']}")
    return body
