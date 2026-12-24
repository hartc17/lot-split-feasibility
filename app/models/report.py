import uuid
from datetime import datetime

from sqlalchemy import JSON, DateTime, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base


class Report(Base):
    __tablename__ = "reports"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    geometry_geojson: Mapped[dict] = mapped_column(JSON, nullable=False)
    frontage_edge_indices: Mapped[list[int]] = mapped_column(JSON, nullable=False)
    zoning_rules: Mapped[dict] = mapped_column(JSON, nullable=False)
    split_lines: Mapped[list[dict] | None] = mapped_column(JSON, nullable=True)
    existing_footprints: Mapped[list[dict] | None] = mapped_column(JSON, nullable=True)
    result: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="pending")
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=datetime.utcnow
    )
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
