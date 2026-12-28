"""Finds the parcel outline at a point, in whichever public layer covers it."""

import logging
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor, as_completed, wait
from dataclasses import dataclass

import requests
from sqlalchemy import func, select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.adapters.arcgis import ArcGISParcelAdapter, ArcGISQueryError
from app.adapters.base import FieldMapping, JurisdictionConfig, ParcelRecord
from app.adapters.db import get_engine
from app.models import ParcelSource

_LOG = logging.getLogger(__name__)

# NC OneMap usually answers within a second, but about one request in seven stalls.
# A second request often gets through while the first one is still waiting.
_STALLED_AFTER_S = 3
_TIMEOUT_S = 15
_FAILURES = (requests.RequestException, ArcGISQueryError)


class ParcelLookupUnavailableError(Exception):
    """A layer covers this point, or may cover it, but could not be asked."""


@dataclass(frozen=True)
class ParcelLookup:
    source: str | None  # None when no layer covers the point
    parcel: ParcelRecord | None = None


def find_parcel(lon: float, lat: float) -> ParcelLookup:
    """Raises ValueError when several different parcels overlap at the point."""
    source = _source_at(lon, lat)
    if source is None:
        return ParcelLookup(source=None)
    adapter = ArcGISParcelAdapter(
        JurisdictionConfig(
            jurisdiction_name=source.name,
            feature_server_url=source.layer_url,
            field_mapping=FieldMapping.from_dict(source.field_map),
        ),
        timeout=_TIMEOUT_S,
    )
    parcel = _first_answer(lambda: adapter.fetch_by_location(lat=lat, lon=lon), source.name)
    return ParcelLookup(source=source.name, parcel=parcel)


def _first_answer(ask: Callable[[], ParcelRecord | None], source_name: str) -> ParcelRecord | None:
    """Asks a second time if the first request fails or stalls, and takes whichever answers first."""
    pool = ThreadPoolExecutor(max_workers=2)
    try:
        requests_sent = [pool.submit(ask)]
        wait(requests_sent, timeout=_STALLED_AFTER_S)
        first = requests_sent[0]
        if not first.done() or isinstance(first.exception(), _FAILURES):
            requests_sent.append(pool.submit(ask))
        for request in as_completed(requests_sent):
            try:
                return request.result()
            except _FAILURES as exc:
                _LOG.warning("Parcel lookup in %s failed: %s", source_name, exc)
        raise ParcelLookupUnavailableError
    finally:
        pool.shutdown(wait=False)


def _source_at(lon: float, lat: float) -> ParcelSource | None:
    engine = get_engine()
    if engine is None:
        return None
    point = func.ST_SetSRID(func.ST_MakePoint(lon, lat), 4326)
    query = select(ParcelSource).where(func.ST_Covers(ParcelSource.coverage, point)).limit(1)
    try:
        with Session(engine) as session:
            return session.scalar(query)
    except SQLAlchemyError as exc:
        _LOG.warning("Parcel source lookup failed: %s", exc)
        raise ParcelLookupUnavailableError from exc
