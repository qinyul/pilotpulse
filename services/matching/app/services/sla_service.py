from datetime import datetime, timezone
from typing import Literal
from uuid import UUID
from redis.asyncio import Redis
from redis.exceptions import RedisError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.exceptions import PilotNotFoundError
from app.models.read_models import PilotRequestReadModel
from app.schemas.curation import PilotSlaOut
from app.services.sla import (
    SLA_TTL_SECONDS,
    build_sla_redis_key,
    compute_sla_snapshot,
)


async def cache_pilot_sla(
    redis: Redis | None,
    pilot_id: UUID,
    curation_deadline_at: datetime,
    now: datetime | None = None,
) -> bool:
    """Store ISO-8601 curation_deadline_at in Redis with TTL matching remaining seconds."""
    if redis is None:
        return False

    snapshot = compute_sla_snapshot("CURATING", curation_deadline_at, now=now)
    if snapshot.remaining_seconds <= 0 or snapshot.curation_deadline_at is None:
        return False

    ttl = min(snapshot.remaining_seconds, SLA_TTL_SECONDS)
    try:
        await redis.set(
            build_sla_redis_key(pilot_id),
            snapshot.curation_deadline_at.isoformat(),
            ex=ttl,
        )
        return True
    except RedisError:
        return False


async def clear_pilot_sla(redis: Redis | None, pilot_id: UUID) -> None:
    """Best-effort removal of a pilot's SLA Redis key when it leaves CURATING."""
    if redis is None:
        return
    try:
        await redis.delete(build_sla_redis_key(pilot_id))
    except RedisError:
        return


async def get_pilot_sla(
    db: AsyncSession,
    redis: Redis | None,
    pilot_id: UUID,
    now: datetime | None = None,
) -> PilotSlaOut:
    """Return SLA countdown for a pilot using Redis TTL cache with PostgreSQL fallback.

    PostgreSQL is intentionally queried first as the authoritative source for
    `pilot.status` while `apps/api` status-transition cache invalidation
    (PP-115/PP-116) is not yet wired, with Redis serving as the active
    `CURATING` TTL cache.
    """
    pilot = await db.get(PilotRequestReadModel, pilot_id)
    if pilot is None:
        raise PilotNotFoundError(f"Pilot request {pilot_id} not found")

    settings = get_settings()
    now_utc = now if now is not None else datetime.now(timezone.utc)

    if pilot.status != "CURATING":
        await clear_pilot_sla(redis, pilot_id)
        snapshot = compute_sla_snapshot(
            pilot_status=pilot.status,
            curation_deadline_at=pilot.curation_deadline_at,
            now=now_utc,
            warning_threshold_hours=settings.SLA_APPROACHING_THRESHOLD_HOURS,
        )
        return PilotSlaOut(
            pilot_id=pilot.id,
            pilot_status=snapshot.pilot_status,
            sla_status=snapshot.sla_status,
            curation_deadline_at=snapshot.curation_deadline_at,
            remaining_hours=snapshot.remaining_hours,
            remaining_minutes=snapshot.remaining_minutes,
            remaining_seconds=snapshot.remaining_seconds,
            source="postgres_fallback",
            checked_at=snapshot.checked_at,
        )

    cached_deadline: datetime | None = None
    if redis is not None:
        try:
            raw_cached = await redis.get(build_sla_redis_key(pilot_id))
            if raw_cached:
                cached_deadline = datetime.fromisoformat(raw_cached)
        except (RedisError, ValueError):
            cached_deadline = None

    source: Literal["redis_cache", "postgres_fallback"]
    if cached_deadline is not None:
        snapshot = compute_sla_snapshot(
            pilot_status=pilot.status,
            curation_deadline_at=cached_deadline,
            now=now_utc,
            warning_threshold_hours=settings.SLA_APPROACHING_THRESHOLD_HOURS,
        )
        source = "redis_cache"
    else:
        snapshot = compute_sla_snapshot(
            pilot_status=pilot.status,
            curation_deadline_at=pilot.curation_deadline_at,
            now=now_utc,
            warning_threshold_hours=settings.SLA_APPROACHING_THRESHOLD_HOURS,
        )
        source = "postgres_fallback"
        if snapshot.remaining_seconds > 0 and pilot.curation_deadline_at is not None:
            await cache_pilot_sla(redis, pilot_id, pilot.curation_deadline_at, now=now_utc)

    return PilotSlaOut(
        pilot_id=pilot.id,
        pilot_status=snapshot.pilot_status,
        sla_status=snapshot.sla_status,
        curation_deadline_at=snapshot.curation_deadline_at,
        remaining_hours=snapshot.remaining_hours,
        remaining_minutes=snapshot.remaining_minutes,
        remaining_seconds=snapshot.remaining_seconds,
        source=source,
        checked_at=snapshot.checked_at,
    )
