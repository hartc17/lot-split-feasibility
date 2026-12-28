from __future__ import annotations

import uuid
from datetime import date, datetime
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
    meets_min_depth: bool = True  # absent from reports saved before depth was a rule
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
    min_lot_depth_ft: float | None = Field(default=None, gt=0)
    max_density_units_per_acre: float | None = Field(default=None, gt=0)


PlainText = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]


class ZonedDistrict(BaseModel):
    code: PlainText
    label: PlainText  # the code with its height, frontage and conditions, such as OX-3-CU
    conditional: bool


class ZonedOverlay(BaseModel):
    layer_id: int
    name: PlainText | None = None


class ZoningContext(BaseModel):
    """What the zoning map says about a parcel. The browser sends it back with each check."""

    source_id: int
    districts: list[ZonedDistrict] = Field(..., min_length=1, max_length=50)
    overlays: list[ZonedOverlay] = Field(default_factory=list, max_length=50)
    fully_covered: bool


class OverlayInfo(BaseModel):
    name: str
    effect: str
    url: str
    changes_rules: bool  # True when the district's own lot rules may not apply


class RuleValues(BaseModel):
    min_lot_area_sqft: float
    min_lot_width_ft: float
    setback_front_ft: float
    setback_side_ft: float
    setback_rear_ft: float
    requires_public_road_frontage: bool
    allows_flag_lots: bool
    minor_subdivision_threshold: int
    min_lot_depth_ft: float | None = None
    max_density_units_per_acre: float | None = None


class DistrictRules(BaseModel):
    values: RuleValues
    section: str
    url: str
    checked_on: date
    not_tested: list[str]  # rules in the code that this app has no input for


class ZoningInfo(BaseModel):
    place: str
    code_url: str | None
    districts: list[ZonedDistrict]
    fully_covered: bool
    overlays: list[OverlayInfo]
    rules: DistrictRules | None  # None when no rules are on file for the district
    rules_apply: bool  # one district, and no overlay that changes its lot rules


class ZoningLookupRequest(BaseModel):
    polygon: dict = Field(..., description="GeoJSON Polygon (EPSG:4326)")


class ZoningLookupResponse(BaseModel):
    """Everything is empty when no zoning map on file includes the parcel."""

    context: ZoningContext | None = None
    zoning: ZoningInfo | None = None
    conditions_urls: list[str] = Field(default_factory=list)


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
    zoning_context: ZoningContext | None = None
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
    zoning: ZoningInfo | None = None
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
