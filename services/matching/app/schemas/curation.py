from datetime import datetime
from decimal import Decimal
from uuid import UUID
from pydantic import BaseModel, ConfigDict


class HealthResponse(BaseModel):
    status: str
    service: str
    database: str
    read_only: bool
    timestamp: datetime


class PilotSpecOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    organization_id: UUID
    created_by_id: UUID
    title: str
    description: str
    required_skills: list[str]
    budget_hours: int
    duration_weeks: int | None = None
    budget_usd_cap: Decimal | None = None
    target_start_date: datetime | None = None
    status: str
    curation_deadline_at: datetime | None = None
    created_at: datetime
    updated_at: datetime


class TalentProfileOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    user_id: UUID
    skills: list[str]
    hourly_rate: Decimal
    is_available: bool
    updated_at: datetime


class TalentListOut(BaseModel):
    data: list[TalentProfileOut]
    limit: int
    offset: int
