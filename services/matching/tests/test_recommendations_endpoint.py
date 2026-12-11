from datetime import datetime, timezone
from decimal import Decimal
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock
from uuid import UUID
from httpx import AsyncClient

from tests.conftest import make_test_jwt


async def test_recommendations_requires_auth_and_admin_role(client: AsyncClient) -> None:
    pilot_id = "22222222-2222-4222-8222-222222222221"
    url = f"/api/matching/pilot/{pilot_id}/recommendations"

    assert (await client.get(url)).status_code == 401

    client_token = make_test_jwt(role="CLIENT")
    assert (
        await client.get(url, headers={"Authorization": f"Bearer {client_token}"})
    ).status_code == 403


async def test_recommendations_returns_404_for_missing_pilot(
    client: AsyncClient, mock_db_session: AsyncMock
) -> None:
    pilot_result = MagicMock()
    pilot_result.scalar_one_or_none.return_value = None
    mock_db_session.execute.return_value = pilot_result

    token = make_test_jwt(role="ADMIN")
    res = await client.get(
        "/api/matching/pilot/99999999-9999-4999-8999-999999999999/recommendations",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res.status_code == 404


async def test_recommendations_returns_top_5_ranked_candidates_with_breakdown(
    client: AsyncClient, mock_db_session: AsyncMock
) -> None:
    now = datetime.now(timezone.utc)
    pilot_id = UUID("22222222-2222-4222-8222-222222222221")
    fake_pilot = SimpleNamespace(
        id=pilot_id,
        title="Checkout Latency Optimization Pilot",
        required_skills=["Python", "FastAPI", "PostgreSQL"],
        budget_hours=100,
        budget_usd_cap=Decimal("12000.00"),
        duration_weeks=4,
        target_start_date=now,
    )

    fake_talents = [
        SimpleNamespace(
            id=UUID(f"44444444-4444-4444-8444-44444444440{i}"),
            user_id=UUID(f"55555555-5555-4555-8555-55555555550{i}"),
            skills=["Python", "FastAPI", "PostgreSQL"][: max(1, 4 - i)],
            hourly_rate=Decimal(str(100 + i * 15)),
            is_available=i < 6,
            updated_at=now,
        )
        for i in range(1, 7)
    ]

    pilot_result = MagicMock()
    pilot_result.scalar_one_or_none.return_value = fake_pilot

    talents_scalars = MagicMock()
    talents_scalars.all.return_value = fake_talents
    talents_result = MagicMock()
    talents_result.scalars.return_value = talents_scalars

    mock_db_session.execute.side_effect = [pilot_result, talents_result]

    token = make_test_jwt(role="ADMIN")
    res = await client.get(
        f"/api/matching/pilot/{pilot_id}/recommendations",
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 200
    body = res.json()
    assert body["pilot_id"] == str(pilot_id)
    assert body["target_hourly_rate"] == "120.00"
    assert body["top_k"] == 5
    assert len(body["recommendations"]) == 5

    top = body["recommendations"][0]
    assert top["talent_profile_id"] == str(fake_talents[0].id)
    assert set(top["breakdown"].keys()) == {
        "skill_match",
        "rate_fit",
        "availability",
        "past_rating",
    }
    scores = [item["match_score"] for item in body["recommendations"]]
    assert scores == sorted(scores, reverse=True)
