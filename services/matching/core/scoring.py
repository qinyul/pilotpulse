from dataclasses import dataclass
from typing import Iterable


@dataclass(frozen=True)
class TalentCandidate:
    talent_profile_id: str
    user_id: str
    full_name: str
    skills: tuple[str, ...]
    hourly_rate: float
    is_available: bool


@dataclass(frozen=True)
class ScoredCandidate:
    talent_profile_id: str
    user_id: str
    full_name: str
    match_score: float
    matched_skills: list[str]
    hourly_rate: float


def calculate_skill_overlap_score(
    required_skills: Iterable[str],
    candidate_skills: Iterable[str],
) -> tuple[float, list[str]]:
    """Deterministic skill-overlap scorer returning a 0.0-1.0 score and matched skills."""
    normalized_required = {skill.strip().lower(): skill.strip() for skill in required_skills if skill.strip()}
    if not normalized_required:
        return 0.0, []

    normalized_candidate = {skill.strip().lower() for skill in candidate_skills if skill.strip()}
    matched = sorted(
        original
        for key, original in normalized_required.items()
        if key in normalized_candidate
    )
    score = round(len(matched) / len(normalized_required), 4)
    return score, matched


def rank_candidates(
    required_skills: Iterable[str],
    candidates: Iterable[TalentCandidate],
) -> list[ScoredCandidate]:
    """Filter available candidates and rank by descending match score, then lower hourly rate."""
    scored: list[ScoredCandidate] = []
    for candidate in candidates:
        if not candidate.is_available:
            continue
        score, matched_skills = calculate_skill_overlap_score(required_skills, candidate.skills)
        scored.append(
            ScoredCandidate(
                talent_profile_id=candidate.talent_profile_id,
                user_id=candidate.user_id,
                full_name=candidate.full_name,
                match_score=score,
                matched_skills=matched_skills,
                hourly_rate=candidate.hourly_rate,
            )
        )

    return sorted(scored, key=lambda item: (-item.match_score, item.hourly_rate, item.full_name))
