from __future__ import annotations

import uuid
from datetime import datetime
from typing import Annotated

from pydantic import BaseModel, Field, StringConstraints, model_validator


class SectionInfo(BaseModel):
    geometry: dict  # GeoJSON Polygon, EPSG:4326 - for map rendering
    area_sqft: float
    area_acres: float
    frontage_ft: float
    buildable_width_ft: float
    buildable_depth_ft: float
    has_direct_frontage: bool
    meets_min_lot_size: bool
    meets_min_frontage: bool
    has_buildable_envelope: bool
    existing_coverage_sqft: float = 0.0
    existing_coverage_pct: float = 0.0


class ManualSplitEvaluation(BaseModel):
    sections: list[SectionInfo]
    all_sections_viable: bool
    flags: list[str]  # RiskCategory values


class ZoningRulesRequest(BaseModel):
    district_code: str = ""
    min_lot_area_sqft: float = Field(..., gt=0)
    min_lot_width_ft: float = Field(..., gt=0)
    setback_front_ft: float = Field(..., ge=0)
    setback_side_ft: float = Field(..., ge=0)
    setback_rear_ft: float = Field(..., ge=0)
    requires_public_road_frontage: bool = True
    allows_flag_lots: bool = False
    flag_lot_min_access_strip_ft: float = Field(default=20.0, gt=0)
    minor_subdivision_threshold: int = Field(default=4, gt=0)
    max_lot_coverage_pct: float | None = Field(default=None, ge=0.0, le=1.0)


class ComputeSplitRequest(BaseModel):
    geometry: dict = Field(..., description="GeoJSON Polygon (EPSG:4326)")
    split_lines: list[dict] = Field(
        ..., min_length=1, max_length=20, description="GeoJSON LineStrings to split along"
    )
    frontage_edge_indices: list[int] = Field(default_factory=list)
    zoning: ZoningRulesRequest
    existing_footprints: list[dict] | None = Field(
        default=None,
        max_length=200,
        description="GeoJSON Polygons of existing building footprints (EPSG:4326)",
    )

    @model_validator(mode="after")
    def geometry_must_be_polygon(self) -> ComputeSplitRequest:
        t = self.geometry.get("type")
        if t not in ("Polygon", "MultiPolygon", "Feature", "FeatureCollection"):
            raise ValueError(f"geometry.type must be a GeoJSON Polygon type, got {t!r}")
        return self


class BuildingsRequest(BaseModel):
    polygon: dict = Field(..., description="GeoJSON Polygon (EPSG:4326)")

    @model_validator(mode="after")
    def geometry_must_be_polygon(self) -> BuildingsRequest:
        t = self.polygon.get("type")
        if t not in ("Polygon", "MultiPolygon"):
            raise ValueError(f"polygon.type must be Polygon or MultiPolygon, got {t!r}")
        return self


class BuildingsResponse(BaseModel):
    footprints: list[dict]  # GeoJSON Polygons, EPSG:4326, clipped to parcel
    source: str
    data_gap: bool


class FeasibilityRequest(BaseModel):
    geometry: dict = Field(..., description="GeoJSON Polygon (EPSG:4326)")
    frontage_edge_indices: list[int] = Field(
        ..., min_length=1, description="0-based indices of contiguous road-facing edges"
    )
    zoning: ZoningRulesRequest
    split_lines: list[dict] | None = Field(
        default=None,
        max_length=20,
        description="Optional GeoJSON LineStrings for manual split evaluation",
    )
    existing_footprints: list[dict] | None = Field(
        default=None,
        max_length=200,
        description="GeoJSON Polygons of existing building footprints (EPSG:4326)",
    )

    @model_validator(mode="after")
    def geometry_must_be_polygon(self) -> FeasibilityRequest:
        t = self.geometry.get("type")
        if t not in ("Polygon", "MultiPolygon", "Feature", "FeatureCollection"):
            raise ValueError(f"geometry.type must be a GeoJSON Polygon type, got {t!r}")
        return self


class GeocodeRequest(BaseModel):
    address: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]


class AddressMatchInfo(BaseModel):
    label: str
    lon: float
    lat: float


class GeocodeResponse(BaseModel):
    matches: list[AddressMatchInfo]


class EdgeInfo(BaseModel):
    index: int
    length_ft: float


class ParseResponse(BaseModel):
    polygon: dict
    edges: list[EdgeInfo]
    area_sqft: float
    area_acres: float


class ParcelLookupRequest(BaseModel):
    lon: float = Field(ge=-180, le=180)
    lat: float = Field(ge=-90, le=90)


class FoundParcel(ParseResponse):
    parcel_id: str
    address: str | None
    source: str


class ParcelLookupResponse(BaseModel):
    covered: bool  # False when no parcel layer includes this place
    parcel: FoundParcel | None


class FlagInfo(BaseModel):
    category: str
    severity: str
    message: str


class ProposedLot(BaseModel):
    geometry: dict  # GeoJSON Polygon, EPSG:4326
    buildable_area: dict | None  # GeoJSON Polygon or MultiPolygon, EPSG:4326
    area_sqft: float
    frontage_ft: float
    width_ft: float
    depth_ft: float
    has_direct_frontage: bool
    existing_coverage_pct: float


class ScenarioSummary(BaseModel):
    num_resulting_lots: int
    lot_layout_type: str
    requires_variance: bool
    requires_rezone: bool
    requires_flag_lot_provision: bool
    subdivision_review_tier: str
    risk_flags: list[FlagInfo]
    lots: list[ProposedLot]


class SubScoreDetail(BaseModel):
    score: int
    weight: float
    explanation: str


class FeasibilityScore(BaseModel):
    overall: int
    recommendation: str
    sub_scores: dict[str, SubScoreDetail]


class FloodZoneInfo(BaseModel):
    geometry: dict  # GeoJSON, EPSG:4326, clipped to the parcel's surroundings
    zone: str  # FEMA zone code, such as AE
    risk: str  # FLOODWAY, HIGH or MODERATE
    parcel_pct: float  # 0.0-1.0


class FeasibilityResponse(BaseModel):
    status: str
    max_theoretical_lots: int | None
    scenarios: list[ScenarioSummary]
    disqualifying_flags: list[FlagInfo]
    flood_zones: list[FloodZoneInfo]
    not_checked: list[str]  # UncheckedRisk values
    data_gap: bool
    score: FeasibilityScore
    manual_split: ManualSplitEvaluation | None = None


class ReportRequest(FeasibilityRequest):
    label: str = Field(..., min_length=1, max_length=100, description="Name shown on the report")


class ReportCreated(BaseModel):
    id: uuid.UUID


class ReportResponse(BaseModel):
    id: uuid.UUID
    label: str
    created_at: datetime
    request: FeasibilityRequest
    result: FeasibilityResponse
