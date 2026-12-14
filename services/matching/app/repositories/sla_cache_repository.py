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


def build_sla_alert_dedupe_key(pilot_id: UUID | str, threshold_hours: int) -> str:
    return f"pilotpulse:sla:alert:{pilot_id}:{threshold_hours}h"


async def acquire_alert_dedupe_lock(
    redis: Redis | None,
    pilot_id: UUID,
    threshold_hours: int,
    ttl_seconds: int,
) -> bool | None:
    """Atomically claim an alert dedupe key via SET NX EX.

    Returns:
      - True if newly claimed (alert should fire),
      - False if already sent (duplicate),
      - None if Redis is unavailable (caller should fall back to audit_logs).
    """
    if redis is None:
        return None
    try:
        claimed = await redis.set(
            build_sla_alert_dedupe_key(pilot_id, threshold_hours),
            "1",
            nx=True,
            ex=ttl_seconds,
        )
        return bool(claimed)
    except RedisError:
        return None


async def release_alert_dedupe_lock(
    redis: Redis | None,
    pilot_id: UUID,
    threshold_hours: int,
) -> None:
    """Release a claimed dedupe key if all configured notification channels failed."""
    if redis is None:
        return
    try:
        await redis.delete(build_sla_alert_dedupe_key(pilot_id, threshold_hours))
    except RedisError:
        return
