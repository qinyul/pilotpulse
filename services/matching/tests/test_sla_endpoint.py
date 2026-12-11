from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from unittest.mock import AsyncMock
from uuid import UUID
from httpx import AsyncClient
from redis.exceptions import RedisError

from tests.conftest import make_test_jwt

PILOT_ID = UUID("22222222-2222-4222-8222-222222222221")


async def test_sla_endpoint_requires_auth_and_admin_role(client: AsyncClient) -> None:
    url = f"/api/pilots/{PILOT_ID}/sla"
    assert (await client.get(url)).status_code == 401

    client_token = make_test_jwt(role="CLIENT")
    assert (
        await client.get(url, headers={"Authorization": f"Bearer {client_token}"})
    ).status_code == 403


async def test_sla_endpoint_returns_404_when_pilot_missing(
    client: AsyncClient, mock_db_session: AsyncMock
) -> None:
    mock_db_session.get.return_value = None

    token = make_test_jwt(role="ADMIN")
    res = await client.get(
        f"/api/pilots/{PILOT_ID}/sla",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res.status_code == 404


async def test_sla_endpoint_uses_redis_cache_hit(
    client: AsyncClient, mock_db_session: AsyncMock, mock_redis: AsyncMock
) -> None:
    deadline = datetime.now(timezone.utc) + timedelta(hours=20, minutes=15)
    mock_db_session.get.return_value = SimpleNamespace(
        id=PILOT_ID,
        status="CURATING",
        curation_deadline_at=deadline,
    )
    mock_redis.get.return_value = deadline.isoformat()

    token = make_test_jwt(role="ADMIN")
    res = await client.get(
        f"/api/pilots/{PILOT_ID}/sla",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["source"] == "redis_cache"
    assert body["sla_status"] == "ON_TRACK"
    assert body["remaining_hours"] == 20


async def test_sla_endpoint_expired_redis_key_falls_back_to_postgres_breached(
    client: AsyncClient, mock_db_session: AsyncMock, mock_redis: AsyncMock
) -> None:
    past_deadline = datetime.now(timezone.utc) - timedelta(hours=2)
    mock_db_session.get.return_value = SimpleNamespace(
        id=PILOT_ID,
        status="CURATING",
        curation_deadline_at=past_deadline,
    )
    mock_redis.get.return_value = None  # Key expired/missing in Redis

    token = make_test_jwt(role="ADMIN")
    res = await client.get(
        f"/api/pilots/{PILOT_ID}/sla",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["source"] == "postgres_fallback"
    assert body["sla_status"] == "BREACHED"
    assert body["remaining_seconds"] == 0
    mock_redis.set.assert_not_called()


async def test_sla_endpoint_degrades_gracefully_on_redis_error(
    client: AsyncClient, mock_db_session: AsyncMock, mock_redis: AsyncMock
) -> None:
    deadline = datetime.now(timezone.utc) + timedelta(hours=5)
    mock_db_session.get.return_value = SimpleNamespace(
        id=PILOT_ID,
        status="CURATING",
        curation_deadline_at=deadline,
    )
    mock_redis.get.side_effect = RedisError("Redis unavailable")
    mock_redis.set.side_effect = RedisError("Redis unavailable")

    token = make_test_jwt(role="ADMIN")
    res = await client.get(
        f"/api/pilots/{PILOT_ID}/sla",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["source"] == "postgres_fallback"
    assert body["sla_status"] == "APPROACHING_BREACH"


async def test_sla_endpoint_warms_redis_cache_on_miss_for_active_curating_pilot(
    client: AsyncClient, mock_db_session: AsyncMock, mock_redis: AsyncMock
) -> None:
    deadline = datetime.now(timezone.utc) + timedelta(hours=24)
    mock_db_session.get.return_value = SimpleNamespace(
        id=PILOT_ID,
        status="CURATING",
        curation_deadline_at=deadline,
    )
    mock_redis.get.return_value = None

    token = make_test_jwt(role="ADMIN")
    res = await client.get(
        f"/api/pilots/{PILOT_ID}/sla",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["source"] == "postgres_fallback"
    assert body["sla_status"] == "ON_TRACK"
    mock_redis.set.assert_awaited_once()


async def test_sla_endpoint_clears_redis_key_for_non_curating_pilot(
    client: AsyncClient, mock_db_session: AsyncMock, mock_redis: AsyncMock
) -> None:
    deadline = datetime.now(timezone.utc) + timedelta(hours=24)
    mock_db_session.get.return_value = SimpleNamespace(
        id=PILOT_ID,
        status="ACTIVE_PILOT",
        curation_deadline_at=deadline,
    )

    token = make_test_jwt(role="ADMIN")
    res = await client.get(
        f"/api/pilots/{PILOT_ID}/sla",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["sla_status"] == "COMPLETED"
    assert body["remaining_seconds"] == 0
    mock_redis.delete.assert_awaited_once()


async def test_sla_endpoint_returns_cancelled_and_clears_redis_key(
    client: AsyncClient, mock_db_session: AsyncMock, mock_redis: AsyncMock
) -> None:
    mock_db_session.get.return_value = SimpleNamespace(
        id=PILOT_ID,
        status="CANCELLED",
        curation_deadline_at=None,
    )

    token = make_test_jwt(role="ADMIN")
    res = await client.get(
        f"/api/pilots/{PILOT_ID}/sla",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["sla_status"] == "CANCELLED"
    assert body["remaining_seconds"] == 0
    mock_redis.delete.assert_awaited_once()
