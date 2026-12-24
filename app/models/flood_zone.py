from datetime import datetime

from geoalchemy2 import Geometry
from sqlalchemy import DateTime, Index, String, func
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base


class FloodZone(Base):
    """A piece of a FEMA flood hazard area.

    Large areas are stored as many small pieces so the spatial index can skip most of them.
    FEMA also maps low-risk land, so ground with no row at all has not been loaded or mapped.
    """

    __tablename__ = "flood_zones"
    __table_args__ = (Index("ix_flood_zones_geom", "geom", postgresql_using="gist"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    dfirm_id: Mapped[str] = mapped_column(String(6), index=True)
    zone: Mapped[str] = mapped_column(String(20))
    subtype: Mapped[str | None] = mapped_column(String(100))
    geom: Mapped[object] = mapped_column(Geometry("POLYGON", srid=4326, spatial_index=False))
    loaded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
