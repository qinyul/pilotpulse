from datetime import datetime
from decimal import Decimal
from typing import Literal
from uuid import UUID
from pydantic import BaseModel, ConfigDict

from app.models.read_models import PilotStatus
from app.services.sla import SlaStatus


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
    budget_hours: Decimal
    duration_weeks: int | None = None
    budget_usd_cap: Decimal | None = None
    target_start_date: datetime | None = None
    status: PilotStatus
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


class ScoreBreakdownOut(BaseModel):
    skill_match: float
    rate_fit: float
    availability: float
    past_rating: float


class TalentRecommendationOut(BaseModel):
    talent_profile_id: UUID
    user_id: UUID
    match_score: float
    match_percentage: float
    matched_skills: list[str]
    hourly_rate: Decimal
    is_available: bool
    breakdown: ScoreBreakdownOut


class PilotRecommendationsOut(BaseModel):
    pilot_id: UUID
    pilot_title: str
    required_skills: list[str]
    target_hourly_rate: Decimal | None = None
    top_k: int
    recommendations: list[TalentRecommendationOut]


class PilotSlaOut(BaseModel):
    pilot_id: UUID
    pilot_status: str
    sla_status: SlaStatus
    curation_deadline_at: datetime | None = None
    remaining_hours: int
    remaining_minutes: int
    remaining_seconds: int
    source: Literal["redis_cache", "postgres_fallback"]
    checked_at: datetime
