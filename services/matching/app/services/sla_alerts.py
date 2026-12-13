from dataclasses import dataclass
from datetime import datetime
from uuid import UUID

DEFAULT_ALERT_THRESHOLDS_HOURS: tuple[int, ...] = (24, 12, 2)
SLA_ALERT_DEDUPE_TTL_SECONDS = 72 * 3600


@dataclass(frozen=True)
class SlaAlertPayload:
    pilot_id: UUID
    pilot_title: str
    threshold_hours: int
    remaining_hours: int
    remaining_minutes: int
    remaining_seconds: int
    curation_deadline_at: datetime


@dataclass(frozen=True)
class SlaAlertRunSummary:
    checked: int
    alerts_sent: int
    skipped_duplicate: int
    errors: int


def determine_due_alert_threshold(
    remaining_seconds: int,
    thresholds_hours: tuple[int, ...] = DEFAULT_ALERT_THRESHOLDS_HOURS,
) -> int | None:
    """Return the lowest crossed threshold (in hours) for `remaining_seconds`, or None."""
    if not thresholds_hours:
        return None

    for threshold_hours in sorted(thresholds_hours):
        if remaining_seconds <= threshold_hours * 3600:
            return threshold_hours

    return None
