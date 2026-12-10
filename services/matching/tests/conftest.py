from collections.abc import AsyncGenerator
from datetime import datetime, timedelta, timezone
from unittest.mock import AsyncMock
import jwt
import pytest
from httpx import ASGITransport, AsyncClient

from app.core.config import get_settings
from app.core.db import get_db
from app.main import app


@pytest.fixture
def mock_db_session() -> AsyncMock:
    session = AsyncMock()
    return session


@pytest.fixture
async def client(mock_db_session: AsyncMock) -> AsyncGenerator[AsyncClient, None]:
    async def _override_get_db() -> AsyncGenerator[AsyncMock, None]:
        yield mock_db_session

    app.dependency_overrides[get_db] = _override_get_db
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
