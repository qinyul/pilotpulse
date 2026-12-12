from datetime import datetime
from uuid import UUID
from redis.asyncio import Redis
from redis.exceptions import RedisError

from app.services.sla import build_sla_redis_key


async def get_deadline(redis: Redis | None, pilot_id: UUID) -> datetime | None:
    if redis is None:
        return None
    try:
        raw_cached = await redis.get(build_sla_redis_key(pilot_id))
        if raw_cached:
            return datetime.fromisoformat(raw_cached)
    except (RedisError, ValueError):
        return None
    return None


async def set_deadline(
    redis: Redis | None,
    pilot_id: UUID,
    deadline: datetime,
    ttl_seconds: int,
) -> bool:
    if redis is None or ttl_seconds <= 0:
        return False
    try:
        await redis.set(
            build_sla_redis_key(pilot_id),
            deadline.isoformat(),
            ex=ttl_seconds,
        )
        return True
    except RedisError:
        return False


async def delete_deadline(redis: Redis | None, pilot_id: UUID) -> None:
    if redis is None:
        return
    try:
        await redis.delete(build_sla_redis_key(pilot_id))
    except RedisError:
        return
