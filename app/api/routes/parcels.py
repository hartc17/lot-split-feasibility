from __future__ import annotations

from fastapi import APIRouter, HTTPException

from app.adapters.parcel_lookup import ParcelLookupUnavailableError, find_parcel
from app.api.routes.parse import describe_parcel
from app.api.schemas import FoundParcel, ParcelLookupRequest, ParcelLookupResponse
from app.parsers.geojson import parse_geojson

router = APIRouter(tags=["parcels"])


@router.post("/lookup", response_model=ParcelLookupResponse)
def lookup_parcel(body: ParcelLookupRequest) -> ParcelLookupResponse:
    try:
        found = find_parcel(body.lon, body.lat)
        if found.parcel is None:
            return ParcelLookupResponse(covered=found.source is not None, parcel=None)
        polygon = parse_geojson(found.parcel.geometry_geojson)
    except ParcelLookupUnavailableError as exc:
        raise HTTPException(
            status_code=503,
            detail="Parcel outlines are not available right now. Try again in a moment, or draw the lot.",
        ) from exc
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return ParcelLookupResponse(
        covered=True,
        parcel=FoundParcel(
            **describe_parcel(polygon).model_dump(),
            parcel_id=found.parcel.apn,
            address=found.parcel.address_normalized,
            source=found.source,
        ),
    )
