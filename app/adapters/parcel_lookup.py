"""Finds the parcel outline at a point, in whichever public layer covers it."""

import logging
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

# NC OneMap usually answers within a second, but sometimes takes up to nine.
_TIMEOUT = 10
_ATTEMPTS = 2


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
        timeout=_TIMEOUT,
    )
    for attempt in range(1, _ATTEMPTS + 1):
        try:
            parcel = adapter.fetch_by_location(lat=lat, lon=lon)
            return ParcelLookup(source=source.name, parcel=parcel)
        except (requests.RequestException, ArcGISQueryError) as exc:
            _LOG.warning("Parcel lookup in %s failed, try %d: %s", source.name, attempt, exc)
    raise ParcelLookupUnavailableError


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
