from collections.abc import AsyncGenerator
from datetime import datetime, timedelta, timezone
import os
from unittest.mock import AsyncMock
import jwt
import pytest
from httpx import ASGITransport, AsyncClient

os.environ.setdefault("SLA_ALERT_WORKER_ENABLED", "false")

from app.core.config import get_settings
from app.core.db import get_db
from app.core.redis import get_redis
from app.main import app


@pytest.fixture
def mock_db_session() -> AsyncMock:
    return AsyncMock()


@pytest.fixture
def mock_redis() -> AsyncMock:
    redis = AsyncMock()
    redis.get.return_value = None
    return redis


@pytest.fixture
async def client(
    mock_db_session: AsyncMock,
    mock_redis: AsyncMock,
) -> AsyncGenerator[AsyncClient, None]:
    async def _override_get_db() -> AsyncGenerator[AsyncMock, None]:
        yield mock_db_session

    app.dependency_overrides[get_db] = _override_get_db
    app.dependency_overrides[get_redis] = lambda: mock_redis
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://testserver") as ac:
        yield ac
    app.dependency_overrides.clear()


def make_test_jwt(
    sub: str = "11111111-1111-4111-8111-111111111111",
    email: str = "admin@pilotpulse.dev",
    role: str = "ADMIN",
    expired: bool = False,
) -> str:
    settings = get_settings()
    exp = datetime.now(timezone.utc) + (
        timedelta(minutes=-5) if expired else timedelta(minutes=30)
    )
    return jwt.encode(
        {
            "sub": sub,
            "email": email,
            "aud": "authenticated",
            "exp": exp,
            "app_metadata": {"role": role},
        },
        settings.SUPABASE_JWT_SECRET,
        algorithm=settings.JWT_ALGORITHM,
    )
