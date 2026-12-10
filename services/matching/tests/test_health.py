from unittest.mock import AsyncMock, MagicMock
from httpx import AsyncClient


async def test_health_and_internal_health(
    client: AsyncClient, mock_db_session: AsyncMock
) -> None:
    mock_db_session.execute.return_value = MagicMock()

    for path in ("/health", "/internal/health"):
        res = await client.get(path)
        assert res.status_code == 200
        body = res.json()
        assert body["status"] == "ok"
        assert body["service"] == "pilotpulse-matching"
        assert body["database"] == "ok"
        assert body["read_only"] is True


async def test_health_returns_503_when_database_is_unavailable(
    client: AsyncClient, mock_db_session: AsyncMock
) -> None:
    mock_db_session.execute.side_effect = RuntimeError("replica connection refused")

    for path in ("/health", "/internal/health"):
        res = await client.get(path)
        assert res.status_code == 503
        body = res.json()
        assert body["status"] == "degraded"
        assert body["database"] == "unavailable"
        assert body["read_only"] is True


async def test_openapi_docs_and_bearer_security_scheme(client: AsyncClient) -> None:
    docs_res = await client.get("/docs")
    assert docs_res.status_code == 200

    openapi_res = await client.get("/openapi.json")
    assert openapi_res.status_code == 200
    spec = openapi_res.json()
    schemes = spec.get("components", {}).get("securitySchemes", {})
    assert "HTTPBearer" in schemes
    assert schemes["HTTPBearer"]["type"] == "http"
    assert schemes["HTTPBearer"]["scheme"] == "bearer"
