from fastapi import APIRouter, HTTPException

from app.adapters.zoning import ZoningUnavailableError, find_zoning
from app.api.schemas import (
    ZonedDistrict,
    ZonedOverlay,
    ZoningContext,
    ZoningLookupRequest,
    ZoningLookupResponse,
)
from app.api.zoning import describe_zoning
from app.parsers.geojson import parse_geojson

router = APIRouter(tags=["zoning"])


@router.post("/lookup", response_model=ZoningLookupResponse)
def look_up_zoning(body: ZoningLookupRequest) -> ZoningLookupResponse:
    try:
        polygon = parse_geojson(body.polygon)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=f"Invalid geometry: {exc}") from exc
    try:
        found = find_zoning(polygon)
        if found is None:
            return ZoningLookupResponse()
        context = ZoningContext(
            source_id=found.source_id,
            districts=[
                ZonedDistrict(code=d.code, label=d.label, conditional=d.conditional)
                for d in found.districts
            ],
            overlays=[ZonedOverlay(layer_id=o.layer_id, name=o.name) for o in found.overlays],
            fully_covered=found.fully_covered,
        )
        return ZoningLookupResponse(
            context=context,
            zoning=describe_zoning(context),
            conditions_urls=[d.conditions_url for d in found.districts if d.conditions_url],
        )
    except ZoningUnavailableError as exc:
        raise HTTPException(
            status_code=503, detail="The zoning map is not available right now."
        ) from exc
