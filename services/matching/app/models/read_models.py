from datetime import datetime
from decimal import Decimal
from enum import StrEnum
from uuid import UUID
from sqlalchemy import Boolean, DateTime, Enum as SAEnum, Integer, Numeric, Text
from sqlalchemy.dialects.postgresql import ARRAY, UUID as PG_UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base


class PilotStatus(StrEnum):
    DRAFT = "DRAFT"
    CURATING = "CURATING"
    ACTIVE_PILOT = "ACTIVE_PILOT"
    COMPLETED = "COMPLETED"
    CANCELLED = "CANCELLED"


class PilotRequestReadModel(Base):
    """Read-only SQLAlchemy mapping for `public.pilot_requests` (owned by apps/api Prisma)."""

    __tablename__ = "pilot_requests"

    id: Mapped[UUID] = mapped_column(PG_UUID(as_uuid=True), primary_key=True)
    organization_id: Mapped[UUID] = mapped_column("org_id", PG_UUID(as_uuid=True))
    created_by_id: Mapped[UUID] = mapped_column("created_by", PG_UUID(as_uuid=True))
    title: Mapped[str] = mapped_column(Text)
    description: Mapped[str] = mapped_column("brief", Text)
    required_skills: Mapped[list[str]] = mapped_column(ARRAY(Text))
    budget_hours: Mapped[Decimal] = mapped_column("hours_cap", Numeric(8, 2), nullable=False)
    duration_weeks: Mapped[int | None] = mapped_column(Integer, nullable=True)
    budget_usd_cap: Mapped[Decimal | None] = mapped_column(
        "budget_usd_cap", Numeric(12, 2), nullable=True
    )
    target_start_date: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    status: Mapped[PilotStatus] = mapped_column(
        SAEnum(PilotStatus, name="pilot_status", native_enum=True, create_type=False)
    )
    curation_deadline_at: Mapped[datetime | None] = mapped_column(
        "sla_deadline_at", DateTime(timezone=True), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class TalentProfileReadModel(Base):
    """Read-only SQLAlchemy mapping for `public.talent_profiles` (owned by apps/api Prisma)."""

    __tablename__ = "talent_profiles"

    id: Mapped[UUID] = mapped_column(PG_UUID(as_uuid=True), primary_key=True)
    user_id: Mapped[UUID] = mapped_column(PG_UUID(as_uuid=True))
    skills: Mapped[list[str]] = mapped_column(ARRAY(Text))
    hourly_rate: Mapped[Decimal] = mapped_column(Numeric(10, 2))
    is_available: Mapped[bool] = mapped_column(Boolean)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
