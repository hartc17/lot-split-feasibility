"""Turns a flood zone lookup into engine constraints and API output."""

from shapely.geometry import mapping

from app.adapters.flood_zones import FloodArea, FloodLookup, FloodRisk
from app.api.schemas import FloodZoneInfo
from app.engine.types import ConstraintInput, ConstraintSeverity, ConstraintType
from app.parsers.projection import project_geometry_to_feet

_SEVERITY = {
    FloodRisk.FLOODWAY: ConstraintSeverity.BLOCKING,
    FloodRisk.HIGH: ConstraintSeverity.SIGNIFICANT,
    FloodRisk.MODERATE: ConstraintSeverity.MINOR,
}


def flood_constraints(lookup: FloodLookup, utm_epsg: str) -> list[ConstraintInput]:
    return [
        ConstraintInput(
            constraint_type=ConstraintType.FLOOD_ZONE,
            severity=_SEVERITY[area.risk],
            geometry=project_geometry_to_feet(area.geometry, utm_epsg),
            label=_label(area),
        )
        for area in lookup.areas
        if area.risk in _SEVERITY
    ]


def flood_zone_info(lookup: FloodLookup) -> list[FloodZoneInfo]:
    return [
        FloodZoneInfo(
            geometry=mapping(area.geometry),
            zone=area.zone,
            risk=area.risk,
            parcel_pct=round(area.parcel_share, 4),
        )
        for area in lookup.areas
        if area.risk in _SEVERITY
    ]


def _label(area: FloodArea) -> str:
    match area.risk:
        case FloodRisk.FLOODWAY:
            return "a FEMA floodway, where new building is normally not allowed"
        case FloodRisk.HIGH:
            return f"a high-risk flood zone (Zone {area.zone}), where building needs a floodplain permit"
        case _:
            return "a moderate-risk flood zone (Zone X, shaded)"
