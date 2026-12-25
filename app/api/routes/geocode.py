from __future__ import annotations

from fastapi import APIRouter, HTTPException

from app.adapters.geocoder import GeocoderUnavailableError, find_address
from app.api.schemas import AddressMatchInfo, GeocodeRequest, GeocodeResponse

router = APIRouter(tags=["geocode"])


# POST, so that addresses stay out of the server's access log.
@router.post("", response_model=GeocodeResponse)
def geocode(body: GeocodeRequest) -> GeocodeResponse:
    try:
        matches = find_address(body.address)
    except GeocoderUnavailableError as exc:
        raise HTTPException(
            status_code=503, detail="Address search is not available right now."
        ) from exc
    return GeocodeResponse(
        matches=[AddressMatchInfo(label=m.label, lon=m.lon, lat=m.lat) for m in matches]
    )
