from __future__ import annotations

from fastapi import APIRouter, HTTPException
from shapely.geometry import mapping

from app.adapters.buildings import fetch_footprints
from app.api.schemas import BuildingsRequest, BuildingsResponse
from app.parsers.geojson import parse_geojson

router = APIRouter(tags=["buildings"])


@router.post("", response_model=BuildingsResponse)
def get_buildings(body: BuildingsRequest) -> BuildingsResponse:
    try:
        parcel = parse_geojson(body.polygon)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=f"Invalid polygon: {exc}") from exc

    result = fetch_footprints(parcel)

    return BuildingsResponse(
        footprints=[dict(mapping(fp)) for fp in result.footprints],
        source=result.source,
        data_gap=result.data_gap,
    )
