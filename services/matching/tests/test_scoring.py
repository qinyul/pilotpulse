from datetime import datetime, timedelta, timezone
from decimal import Decimal
from uuid import UUID

from app.services.scoring import (
    AVAILABILITY_WEIGHT,
    DEFAULT_TOP_K,
    NEUTRAL_RATE_BASELINE,
    NEUTRAL_RATING_BASELINE,
    RATE_WEIGHT,
    RATING_WEIGHT,
    SKILL_WEIGHT,
    PilotBriefInput,
    TalentCandidateInput,
    rank_candidates,
    score_candidate,
)

PILOT_ID = UUID("22222222-2222-4222-8222-222222222221")


def _make_brief(**overrides: object) -> PilotBriefInput:
    defaults: dict[str, object] = {
        "pilot_id": PILOT_ID,
        "title": "Checkout Optimization Pilot",
        "required_skills": ("Python", "FastAPI", "PostgreSQL", "Docker"),
        "budget_hours": 100,
        "budget_usd_cap": Decimal("10000.00"),  # $100/hr target
        "duration_weeks": 4,
        "target_start_date": datetime(2026, 12, 20, tzinfo=timezone.utc),
    }
    defaults.update(overrides)
    return PilotBriefInput(**defaults)  # type: ignore[arg-type]


def _make_candidate(idx: int, **overrides: object) -> TalentCandidateInput:
    defaults: dict[str, object] = {
        "talent_profile_id": UUID(f"00000000-0000-4000-8000-00000000000{idx}"),
        "user_id": UUID(f"10000000-0000-4000-8000-00000000000{idx}"),
        "skills": ("python", "FASTAPI", " postgresql ", "Docker"),
        "hourly_rate": Decimal("100.00"),
        "is_available": True,
        "available_from": datetime(2026, 12, 15, tzinfo=timezone.utc),
        "past_pilot_rating": 5.0,
    }
    defaults.update(overrides)
    return TalentCandidateInput(**defaults)  # type: ignore[arg-type]


def test_weights_sum_to_one_and_perfect_match_scores_1_0() -> None:
    assert round(SKILL_WEIGHT + RATE_WEIGHT + AVAILABILITY_WEIGHT + RATING_WEIGHT, 4) == 1.0

    brief = _make_brief()
    candidate = _make_candidate(1)
    scored = score_candidate(brief, candidate)

    assert scored.match_score == 1.0
    assert scored.match_percentage == 100.0
    assert scored.matched_skills == ["Docker", "FastAPI", "PostgreSQL", "Python"]
    assert scored.breakdown.skill_match == 1.0
    assert scored.breakdown.rate_fit == 1.0
    assert scored.breakdown.availability == 1.0
    assert scored.breakdown.past_rating == 1.0


def test_over_budget_rate_penalty_availability_decay_and_cold_start_rating() -> None:
    brief = _make_brief()
    # 50% skill match (2/4), $150/hr vs $100/hr -> rate_fit=0.5, 15 days late -> avail=0.5, no rating -> 0.5
    candidate = _make_candidate(
        2,
        skills=("Python", "PostgreSQL"),
        hourly_rate=Decimal("150.00"),
        available_from=brief.target_start_date + timedelta(days=15),  # type: ignore[operator]
        past_pilot_rating=None,
    )
    scored = score_candidate(brief, candidate)

    assert scored.breakdown.skill_match == 0.5
    assert scored.breakdown.rate_fit == 0.5
    assert scored.breakdown.availability == 0.5
    assert scored.breakdown.past_rating == NEUTRAL_RATING_BASELINE
    assert scored.match_score == 0.5
    assert scored.match_percentage == 50.0


def test_null_brief_fields_and_unavailable_candidate_handled_safely() -> None:
    brief = _make_brief(required_skills=(), budget_usd_cap=None, target_start_date=None)
    candidate = _make_candidate(3, is_available=False, past_pilot_rating=None)
    scored = score_candidate(brief, candidate)

    assert scored.breakdown.skill_match == 0.0
    assert scored.breakdown.rate_fit == NEUTRAL_RATE_BASELINE
    assert scored.breakdown.availability == 0.0
    assert scored.breakdown.past_rating == NEUTRAL_RATING_BASELINE
    assert scored.match_score == round(
        RATE_WEIGHT * NEUTRAL_RATE_BASELINE + RATING_WEIGHT * NEUTRAL_RATING_BASELINE, 4
    )


def test_deterministic_tie_breaking_and_top_5_truncation() -> None:
    brief = _make_brief()
    candidates = [
        # 7 candidates; 2 tied at 1.0 with different hourly rates
        _make_candidate(1, hourly_rate=Decimal("95.00")),
        _make_candidate(2, hourly_rate=Decimal("80.00")),
        _make_candidate(3, skills=("Python", "FastAPI", "PostgreSQL")),
        _make_candidate(4, skills=("Python", "FastAPI")),
        _make_candidate(5, skills=("Python",)),
        _make_candidate(6, skills=()),
        _make_candidate(7, skills=(), is_available=False),
    ]

    ranked = rank_candidates(brief, candidates)
    assert len(ranked) == DEFAULT_TOP_K == 5
    # Lower hourly rate wins tie at 1.0
    assert ranked[0].talent_profile_id == candidates[1].talent_profile_id
    assert ranked[1].talent_profile_id == candidates[0].talent_profile_id
    # Scores are strictly non-increasing
    scores = [item.match_score for item in ranked]
    assert scores == sorted(scores, reverse=True)


def test_availability_handles_naive_vs_utc_aware_datetimes() -> None:
    brief = _make_brief(target_start_date=datetime(2026, 12, 20, 0, 0))  # naive
    candidate = _make_candidate(
        1,
        available_from=datetime(2026, 12, 20, 0, 0, tzinfo=timezone.utc),  # aware
    )
    scored = score_candidate(brief, candidate)
    assert scored.breakdown.availability == 1.0
