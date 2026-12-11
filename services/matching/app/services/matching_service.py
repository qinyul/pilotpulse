from uuid import UUID
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.read_models import PilotRequestReadModel, TalentProfileReadModel
from app.schemas.curation import (
    PilotRecommendationsOut,
    ScoreBreakdownOut,
    TalentRecommendationOut,
)
from app.services.scoring import (
    DEFAULT_TOP_K,
    PilotBriefInput,
    TalentCandidateInput,
    compute_target_hourly_rate,
    rank_candidates,
)


class PilotNotFoundError(Exception):
    """Raised when a requested pilot_id does not exist in pilot_requests."""


async def get_pilot_recommendations(
    db: AsyncSession,
    pilot_id: UUID,
    top_k: int = DEFAULT_TOP_K,
) -> PilotRecommendationsOut:
    pilot_result = await db.execute(
        select(PilotRequestReadModel).where(PilotRequestReadModel.id == pilot_id)
    )
    pilot = pilot_result.scalar_one_or_none()
    if pilot is None:
        raise PilotNotFoundError(f"Pilot request {pilot_id} not found")

    talents_result = await db.execute(
        select(TalentProfileReadModel).where(TalentProfileReadModel.is_available.is_(True))
    )
    talent_rows = talents_result.scalars().all()

    brief = PilotBriefInput(
        pilot_id=pilot.id,
        title=pilot.title,
        required_skills=tuple(pilot.required_skills or []),
        budget_hours=pilot.budget_hours,
        budget_usd_cap=pilot.budget_usd_cap,
        duration_weeks=pilot.duration_weeks,
        target_start_date=pilot.target_start_date,
    )

    candidates = [
        TalentCandidateInput(
            talent_profile_id=row.id,
            user_id=row.user_id,
            skills=tuple(row.skills or []),
            hourly_rate=row.hourly_rate,
            is_available=row.is_available,
            available_from=getattr(row, "available_from", None),
            past_pilot_rating=getattr(row, "past_pilot_rating", None),
        )
        for row in talent_rows
    ]

    target_rate = compute_target_hourly_rate(brief.budget_usd_cap, brief.budget_hours)
    ranked = rank_candidates(brief, candidates, top_k=top_k, target_hourly_rate=target_rate)

    return PilotRecommendationsOut(
        pilot_id=pilot.id,
        pilot_title=pilot.title,
        required_skills=list(brief.required_skills),
        target_hourly_rate=target_rate,
        top_k=top_k,
        recommendations=[
            TalentRecommendationOut(
                talent_profile_id=item.talent_profile_id,
                user_id=item.user_id,
                match_score=item.match_score,
                match_percentage=item.match_percentage,
                matched_skills=item.matched_skills,
                hourly_rate=item.hourly_rate,
                is_available=item.is_available,
                breakdown=ScoreBreakdownOut(
                    skill_match=item.breakdown.skill_match,
                    rate_fit=item.breakdown.rate_fit,
                    availability=item.breakdown.availability,
                    past_rating=item.breakdown.past_rating,
                ),
            )
            for item in ranked
        ],
    )
