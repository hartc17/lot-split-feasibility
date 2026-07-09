from __future__ import annotations

from fastapi import APIRouter, HTTPException
from shapely.geometry import mapping, shape

from app.adapters.buildings import fetch_footprints
from app.api.schemas import BuildingsRequest, BuildingsResponse

router = APIRouter(tags=["buildings"])


@router.post("", response_model=BuildingsResponse)
async def get_buildings(body: BuildingsRequest) -> BuildingsResponse:
    try:
        parcel = shape(body.polygon)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Invalid polygon: {exc}") from exc

    footprints, data_gap = fetch_footprints(parcel)
    source = "microsoft_global_ml" if not data_gap else "none"

    return BuildingsResponse(
        footprints=[dict(mapping(fp)) for fp in footprints],
        source=source,
        data_gap=data_gap,
    )
