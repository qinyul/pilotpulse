from collections.abc import Iterable
from dataclasses import dataclass
from datetime import datetime, timezone
from decimal import Decimal, ROUND_HALF_UP
from uuid import UUID

SKILL_WEIGHT = 0.50
RATE_WEIGHT = 0.20
AVAILABILITY_WEIGHT = 0.20
RATING_WEIGHT = 0.10

NEUTRAL_RATE_BASELINE = 0.5
NEUTRAL_RATING_BASELINE = 0.5
MAX_RATING = 5.0
AVAILABILITY_DECAY_DAYS = 30.0
DEFAULT_TOP_K = 5


@dataclass(frozen=True)
class PilotBriefInput:
    pilot_id: UUID
    title: str
    required_skills: tuple[str, ...]
    budget_hours: int
    budget_usd_cap: Decimal | None = None
    duration_weeks: int | None = None
    target_start_date: datetime | None = None


@dataclass(frozen=True)
class TalentCandidateInput:
    talent_profile_id: UUID
    user_id: UUID
    skills: tuple[str, ...]
    hourly_rate: Decimal
    is_available: bool
    available_from: datetime | None = None
    past_pilot_rating: float | None = None


@dataclass(frozen=True)
class ScoreBreakdown:
    skill_match: float
    rate_fit: float
    availability: float
    past_rating: float


@dataclass(frozen=True)
class ScoredCandidate:
    talent_profile_id: UUID
    user_id: UUID
    match_score: float
    match_percentage: float
    matched_skills: list[str]
    hourly_rate: Decimal
    is_available: bool
    breakdown: ScoreBreakdown


def _ensure_utc(dt: datetime) -> datetime:
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt.astimezone(timezone.utc)


def compute_target_hourly_rate(
    budget_usd_cap: Decimal | None,
    budget_hours: int,
) -> Decimal | None:
    if budget_usd_cap is None or budget_hours <= 0 or budget_usd_cap <= 0:
        return None
    return (budget_usd_cap / Decimal(budget_hours)).quantize(
        Decimal("0.01"), rounding=ROUND_HALF_UP
    )


def compute_skill_score(
    required_skills: Iterable[str],
    candidate_skills: Iterable[str],
) -> tuple[float, list[str]]:
    normalized_required = {
        s.strip().lower(): s.strip() for s in required_skills if s and s.strip()
    }
    if not normalized_required:
        return 0.0, []

    normalized_candidate = {s.strip().lower() for s in candidate_skills if s and s.strip()}
    matched = sorted(
        original for key, original in normalized_required.items() if key in normalized_candidate
    )
    score = round(len(matched) / len(normalized_required), 4)
    return score, matched


def compute_rate_score(
    hourly_rate: Decimal,
    target_hourly_rate: Decimal | float | None,
) -> float:
    if target_hourly_rate is None or target_hourly_rate <= 0:
        return NEUTRAL_RATE_BASELINE

    rate = float(hourly_rate)
    target = float(target_hourly_rate)
    if rate <= target:
        return 1.0

    overage_ratio = (rate - target) / target
    return round(max(0.0, 1.0 - overage_ratio), 4)


def compute_availability_score(
    is_available: bool,
    target_start_date: datetime | None,
    available_from: datetime | None = None,
) -> float:
    if not is_available:
        return 0.0

    if target_start_date is None or available_from is None:
        return 1.0

    target_utc = _ensure_utc(target_start_date)
    available_utc = _ensure_utc(available_from)

    if available_utc <= target_utc:
        return 1.0

    delay_days = (available_utc - target_utc).total_seconds() / 86400.0
    return round(max(0.0, 1.0 - (delay_days / AVAILABILITY_DECAY_DAYS)), 4)


def compute_rating_score(past_pilot_rating: float | None) -> float:
    if past_pilot_rating is None:
        return NEUTRAL_RATING_BASELINE

    normalized = past_pilot_rating / MAX_RATING
    return round(min(1.0, max(0.0, normalized)), 4)


def score_candidate(
    brief: PilotBriefInput,
    candidate: TalentCandidateInput,
    target_hourly_rate: Decimal | float | None = None,
) -> ScoredCandidate:
    if target_hourly_rate is None:
        target_hourly_rate = compute_target_hourly_rate(brief.budget_usd_cap, brief.budget_hours)

    skill_score, matched_skills = compute_skill_score(brief.required_skills, candidate.skills)
    rate_score = compute_rate_score(candidate.hourly_rate, target_hourly_rate)
    availability_score = compute_availability_score(
        candidate.is_available,
        brief.target_start_date,
        candidate.available_from,
    )
    rating_score = compute_rating_score(candidate.past_pilot_rating)

    composite = round(
        SKILL_WEIGHT * skill_score
        + RATE_WEIGHT * rate_score
        + AVAILABILITY_WEIGHT * availability_score
        + RATING_WEIGHT * rating_score,
        4,
    )

    return ScoredCandidate(
        talent_profile_id=candidate.talent_profile_id,
        user_id=candidate.user_id,
        match_score=composite,
        match_percentage=round(composite * 100, 2),
        matched_skills=matched_skills,
        hourly_rate=candidate.hourly_rate,
        is_available=candidate.is_available,
        breakdown=ScoreBreakdown(
            skill_match=skill_score,
            rate_fit=rate_score,
            availability=availability_score,
            past_rating=rating_score,
        ),
    )


def rank_candidates(
    brief: PilotBriefInput,
    candidates: Iterable[TalentCandidateInput],
    top_k: int = DEFAULT_TOP_K,
    target_hourly_rate: Decimal | float | None = ...,  # type: ignore[assignment]
) -> list[ScoredCandidate]:
    target_rate = (
        compute_target_hourly_rate(brief.budget_usd_cap, brief.budget_hours)
        if target_hourly_rate is ...
        else target_hourly_rate
    )
    scored = [score_candidate(brief, candidate, target_rate) for candidate in candidates]
    ranked = sorted(
        scored,
        key=lambda item: (
            -item.match_score,
            -item.breakdown.skill_match,
            item.hourly_rate,
            str(item.talent_profile_id),
        ),
    )
    return ranked[: max(0, top_k)]
