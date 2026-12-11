from dataclasses import dataclass
from datetime import datetime, timezone
from enum import StrEnum
from uuid import UUID

from app.core.time import ensure_utc

SLA_DURATION_HOURS = 48
SLA_TTL_SECONDS = SLA_DURATION_HOURS * 3600
SLA_REDIS_KEY_PREFIX = "pilotpulse:sla:"
DEFAULT_WARNING_THRESHOLD_HOURS = 12


class SlaStatus(StrEnum):
    ON_TRACK = "ON_TRACK"
    APPROACHING_BREACH = "APPROACHING_BREACH"
    BREACHED = "BREACHED"
    NOT_STARTED = "NOT_STARTED"
    COMPLETED = "COMPLETED"
    CANCELLED = "CANCELLED"


@dataclass(frozen=True)
class SlaSnapshot:
    pilot_status: str
    sla_status: SlaStatus
    curation_deadline_at: datetime | None
    remaining_hours: int
    remaining_minutes: int
    remaining_seconds: int
    checked_at: datetime


def build_sla_redis_key(pilot_id: UUID | str) -> str:
    return f"{SLA_REDIS_KEY_PREFIX}{pilot_id}"


def compute_sla_snapshot(
    pilot_status: str,
    curation_deadline_at: datetime | None,
    now: datetime | None = None,
    warning_threshold_hours: int = DEFAULT_WARNING_THRESHOLD_HOURS,
) -> SlaSnapshot:
    """Pure, deterministic 48-hour curation SLA countdown & status classifier."""
    now_utc = ensure_utc(now) if now is not None else datetime.now(timezone.utc)
    deadline_utc = ensure_utc(curation_deadline_at) if curation_deadline_at is not None else None

    if pilot_status == "DRAFT":
        return SlaSnapshot(
            pilot_status=pilot_status,
            sla_status=SlaStatus.NOT_STARTED,
            curation_deadline_at=deadline_utc,
            remaining_hours=0,
            remaining_minutes=0,
            remaining_seconds=0,
            checked_at=now_utc,
        )

    if pilot_status == "CANCELLED":
        return SlaSnapshot(
            pilot_status=pilot_status,
            sla_status=SlaStatus.CANCELLED,
            curation_deadline_at=deadline_utc,
            remaining_hours=0,
            remaining_minutes=0,
            remaining_seconds=0,
            checked_at=now_utc,
        )

    if pilot_status != "CURATING":
        return SlaSnapshot(
            pilot_status=pilot_status,
            sla_status=SlaStatus.COMPLETED,
            curation_deadline_at=deadline_utc,
            remaining_hours=0,
            remaining_minutes=0,
            remaining_seconds=0,
            checked_at=now_utc,
        )

    if deadline_utc is None:
        return SlaSnapshot(
            pilot_status=pilot_status,
            sla_status=SlaStatus.NOT_STARTED,
            curation_deadline_at=None,
            remaining_hours=0,
            remaining_minutes=0,
            remaining_seconds=0,
            checked_at=now_utc,
        )

    remaining_seconds = max(0, int((deadline_utc - now_utc).total_seconds()))
    remaining_hours = remaining_seconds // 3600
    remaining_minutes = (remaining_seconds % 3600) // 60

    warning_threshold_seconds = warning_threshold_hours * 3600
    if remaining_seconds == 0:
        sla_status = SlaStatus.BREACHED
    elif remaining_seconds <= warning_threshold_seconds:
        sla_status = SlaStatus.APPROACHING_BREACH
    else:
        sla_status = SlaStatus.ON_TRACK

    return SlaSnapshot(
        pilot_status=pilot_status,
        sla_status=sla_status,
        curation_deadline_at=deadline_utc,
        remaining_hours=remaining_hours,
        remaining_minutes=remaining_minutes,
        remaining_seconds=remaining_seconds,
        checked_at=now_utc,
    )
