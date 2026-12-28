import uuid

from geoalchemy2 import Geometry
from sqlalchemy import ForeignKey, Index, Text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base
from app.models.jurisdiction import Jurisdiction


class ZoningSource(Base):
    """A place's public zoning map: its district layer, its overlay layers and the area to ask about."""

    __tablename__ = "zoning_sources"
    __table_args__ = (Index("ix_zoning_sources_coverage", "coverage", postgresql_using="gist"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    jurisdiction_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("jurisdictions.id"), unique=True)
    districts_url: Mapped[str] = mapped_column(Text)
    # Which layer fields hold the code, label, conditional and conditions_url.
    field_map: Mapped[dict] = mapped_column(JSONB)
    overlays_url: Mapped[str] = mapped_column(Text)
    overlay_name_field: Mapped[str] = mapped_column(Text)
    # Layer id -> name, effect, url, and whether it replaces the district's own lot rules.
    overlays: Mapped[dict] = mapped_column(JSONB)
    terms_url: Mapped[str] = mapped_column(Text)
    coverage: Mapped[object] = mapped_column(Geometry("POLYGON", srid=4326, spatial_index=False))

    jurisdiction: Mapped[Jurisdiction] = relationship()
