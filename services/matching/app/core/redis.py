from redis.asyncio import Redis

from app.core.config import get_settings

_redis_client: Redis | None = None


def get_redis() -> Redis:
    """Return the shared async Redis client (decode_responses=True)."""
    global _redis_client
    if _redis_client is None:
        settings = get_settings()
        _redis_client = Redis.from_url(
            settings.REDIS_URL,
            decode_responses=True,
            socket_connect_timeout=1.0,
            socket_timeout=1.0,
        )
    return _redis_client


async def close_redis() -> None:
    """Close the shared async Redis client during FastAPI lifespan shutdown."""
    global _redis_client
    if _redis_client is not None:
        await _redis_client.aclose()
        _redis_client = None
