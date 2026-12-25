from geoalchemy2 import Geometry
from sqlalchemy import Index, String, Text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base


class ParcelSource(Base):
    """A public ArcGIS layer that parcel outlines are looked up in, and the area it covers."""

    __tablename__ = "parcel_sources"
    __table_args__ = (Index("ix_parcel_sources_coverage", "coverage", postgresql_using="gist"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(100), unique=True)  # shown to users as the credit
    layer_url: Mapped[str] = mapped_column(Text)
    field_map: Mapped[dict] = mapped_column(JSONB)
    terms_url: Mapped[str] = mapped_column(Text)
    coverage: Mapped[object] = mapped_column(Geometry("POLYGON", srid=4326, spatial_index=False))
