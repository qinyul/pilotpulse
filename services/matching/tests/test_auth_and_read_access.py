from datetime import datetime, timezone
from decimal import Decimal
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch
from uuid import UUID
import pytest
from httpx import AsyncClient

from app.core.config import Settings
from app.core.db import create_read_only_engine, engine
from tests.conftest import make_test_jwt


async def test_protected_routes_reject_missing_invalid_and_expired_jwt(
    client: AsyncClient,
) -> None:
    pilot_id = "22222222-2222-4222-8222-222222222221"
    expired_token = make_test_jwt(role="ADMIN", expired=True)

    for path in (f"/api/matching/pilots/{pilot_id}", "/api/matching/talents"):
        missing_res = await client.get(path)
        assert missing_res.status_code == 401

        bad_res = await client.get(path, headers={"Authorization": "Bearer not-a-valid-jwt"})
        assert bad_res.status_code == 401

        expired_res = await client.get(
            path, headers={"Authorization": f"Bearer {expired_token}"}
        )
        assert expired_res.status_code == 401


async def test_pentest_idor_blocks_client_and_talent_roles_with_403(
    client: AsyncClient, mock_db_session: AsyncMock
) -> None:
    pilot_id = "22222222-2222-4222-8222-222222222221"

    for non_admin_role in ("CLIENT", "TALENT"):
        token = make_test_jwt(role=non_admin_role)
        for path in (f"/api/matching/pilots/{pilot_id}", "/api/matching/talents"):
            res = await client.get(path, headers={"Authorization": f"Bearer {token}"})
            assert res.status_code == 403
            assert res.json()["detail"] == "Insufficient permissions for this resource"

    mock_db_session.execute.assert_not_called()


async def test_get_pilot_spec_returns_404_when_not_found(
    client: AsyncClient, mock_db_session: AsyncMock
) -> None:
    result_mock = MagicMock()
    result_mock.scalar_one_or_none.return_value = None
    mock_db_session.execute.return_value = result_mock

    token = make_test_jwt(role="ADMIN")
    res = await client.get(
        "/api/matching/pilots/99999999-9999-4999-8999-999999999999",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res.status_code == 404
    assert res.json()["detail"] == "Pilot request not found"


async def test_get_pilot_spec_with_valid_admin_jwt(
    client: AsyncClient, mock_db_session: AsyncMock
) -> None:
    now = datetime.now(timezone.utc)
    pilot_id = UUID("22222222-2222-4222-8222-222222222221")
    fake_pilot = SimpleNamespace(
        id=pilot_id,
        organization_id=UUID("11111111-1111-4111-8111-111111111111"),
        created_by_id=UUID("33333333-3333-4333-8333-333333333333"),
        title="Checkout Latency Optimization Pilot",
        description="Profile PostgreSQL queries and optimize Next.js checkout.",
        required_skills=["TypeScript", "PostgreSQL"],
        budget_hours=80,
        duration_weeks=4,
        budget_usd_cap=Decimal("12000.00"),
        target_start_date=now,
        status="CURATING",
        curation_deadline_at=now,
        created_at=now,
        updated_at=now,
    )

    result_mock = MagicMock()
    result_mock.scalar_one_or_none.return_value = fake_pilot
    mock_db_session.execute.return_value = result_mock

    token = make_test_jwt(role="ADMIN")
    res = await client.get(
        f"/api/matching/pilots/{pilot_id}",
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 200
    body = res.json()
    assert body["id"] == str(pilot_id)
    assert body["title"] == "Checkout Latency Optimization Pilot"
    assert body["duration_weeks"] == 4


async def test_list_talents_with_valid_admin_jwt(
    client: AsyncClient, mock_db_session: AsyncMock
) -> None:
    now = datetime.now(timezone.utc)
    fake_talent = SimpleNamespace(
        id=UUID("44444444-4444-4444-8444-444444444444"),
        user_id=UUID("55555555-5555-4555-8555-555555555555"),
        skills=["Python", "FastAPI", "PostgreSQL"],
        hourly_rate=Decimal("135.00"),
        is_available=True,
        updated_at=now,
    )

    scalars_mock = MagicMock()
    scalars_mock.all.return_value = [fake_talent]
    result_mock = MagicMock()
    result_mock.scalars.return_value = scalars_mock
    mock_db_session.execute.return_value = result_mock

    token = make_test_jwt(role="ADMIN")
    res = await client.get(
        "/api/matching/talents?limit=10&offset=0",
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 200
    body = res.json()
    assert body["limit"] == 10
    assert body["offset"] == 0
    assert len(body["data"]) == 1
    assert body["data"][0]["skills"] == ["Python", "FastAPI", "PostgreSQL"]


def test_async_engine_enforces_read_only_transactions() -> None:
    assert engine.dialect.name == "postgresql"
    assert engine.dialect.driver == "asyncpg"

    with patch("app.core.db.create_async_engine") as mock_create_engine:
        create_read_only_engine()
        mock_create_engine.assert_called_once()
        _, kwargs = mock_create_engine.call_args
        assert kwargs["pool_pre_ping"] is True
        assert kwargs["connect_args"] == {
            "server_settings": {"default_transaction_read_only": "on"}
        }


def test_production_rejects_placeholder_jwt_secret() -> None:
    with pytest.raises(ValueError, match="SUPABASE_JWT_SECRET"):
        Settings(APP_ENV="production", SUPABASE_JWT_SECRET="your-supabase-jwt-secret")
