from rest_framework.test import APIClient
from core.scoring import TalentCandidate, calculate_skill_overlap_score, rank_candidates


def test_internal_health_endpoint() -> None:
    client = APIClient()
    response = client.get("/internal/health")

    assert response.status_code == 200
    payload = response.json()
    assert payload["status"] == "ok"
    assert payload["service"] == "pilotpulse-matching"


def test_skill_overlap_scoring_and_ranking() -> None:
    score, matched = calculate_skill_overlap_score(
        required_skills=["Python", "Django", "PostgreSQL"],
        candidate_skills=["python", "postgresql", "Docker"],
    )
    assert score == round(2 / 3, 4)
    assert matched == ["PostgreSQL", "Python"]

    candidates = [
        TalentCandidate(
            talent_profile_id="tp-1",
            user_id="u-1",
            full_name="Devon Fullstack",
            skills=("TypeScript", "PostgreSQL"),
            hourly_rate=125.0,
            is_available=True,
        ),
        TalentCandidate(
            talent_profile_id="tp-2",
            user_id="u-2",
            full_name="Priya Python",
            skills=("Python", "Django", "PostgreSQL"),
            hourly_rate=135.0,
            is_available=True,
        ),
        TalentCandidate(
            talent_profile_id="tp-3",
            user_id="u-3",
            full_name="Unavailable Expert",
            skills=("Python", "Django", "PostgreSQL"),
            hourly_rate=90.0,
            is_available=False,
        ),
    ]

    ranked = rank_candidates(["Python", "Django", "PostgreSQL"], candidates)
    assert len(ranked) == 2
    assert ranked[0].talent_profile_id == "tp-2"
    assert ranked[0].match_score == 1.0
    assert ranked[1].talent_profile_id == "tp-1"
    assert ranked[1].match_score == round(1 / 3, 4)
