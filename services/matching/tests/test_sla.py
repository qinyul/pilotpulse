from datetime import datetime, timedelta, timezone

from app.models.read_models import PilotRequestReadModel, PilotStatus
from app.services.sla import SlaStatus, compute_sla_snapshot


def test_curating_on_track_over_12_hours() -> None:
    now = datetime(2026, 12, 11, 12, 0, 0, tzinfo=timezone.utc)
    deadline = now + timedelta(hours=30, minutes=45, seconds=20)

    snapshot = compute_sla_snapshot("CURATING", deadline, now=now)
    assert snapshot.sla_status == SlaStatus.ON_TRACK
    assert snapshot.remaining_hours == 30
    assert snapshot.remaining_minutes == 45
    assert snapshot.remaining_seconds == 30 * 3600 + 45 * 60 + 20


def test_curating_approaching_breach_at_or_below_12_hours() -> None:
    now = datetime(2026, 12, 11, 12, 0, 0, tzinfo=timezone.utc)
    deadline = now + timedelta(hours=12)

    snapshot = compute_sla_snapshot("CURATING", deadline, now=now)
    assert snapshot.sla_status == SlaStatus.APPROACHING_BREACH
    assert snapshot.remaining_hours == 12
    assert snapshot.remaining_minutes == 0


def test_curating_breached_when_past_deadline() -> None:
    now = datetime(2026, 12, 11, 12, 0, 0, tzinfo=timezone.utc)
    deadline = now - timedelta(minutes=10)

    snapshot = compute_sla_snapshot("CURATING", deadline, now=now)
    assert snapshot.sla_status == SlaStatus.BREACHED
    assert snapshot.remaining_hours == 0
    assert snapshot.remaining_minutes == 0
    assert snapshot.remaining_seconds == 0


def test_non_curating_statuses_return_not_started_or_completed() -> None:
    now = datetime(2026, 12, 11, 12, 0, 0, tzinfo=timezone.utc)
    deadline = now + timedelta(hours=24)

    draft = compute_sla_snapshot("DRAFT", None, now=now)
    assert draft.sla_status == SlaStatus.NOT_STARTED
    assert draft.remaining_seconds == 0

    active = compute_sla_snapshot("ACTIVE_PILOT", deadline, now=now)
    assert active.sla_status == SlaStatus.COMPLETED
    assert active.remaining_seconds == 0


def test_sla_handles_naive_vs_utc_aware_datetimes() -> None:
    now_naive = datetime(2026, 12, 11, 12, 0, 0)  # naive
    deadline_utc = datetime(2026, 12, 11, 18, 30, 0, tzinfo=timezone.utc)

    snapshot = compute_sla_snapshot("CURATING", deadline_utc, now=now_naive)
    assert snapshot.sla_status == SlaStatus.APPROACHING_BREACH
    assert snapshot.remaining_hours == 6
    assert snapshot.remaining_minutes == 30


def test_cancelled_returns_cancelled_with_or_without_deadline() -> None:
    now = datetime(2026, 12, 11, 12, 0, 0, tzinfo=timezone.utc)

    without_deadline = compute_sla_snapshot("CANCELLED", None, now=now)
    assert without_deadline.sla_status == SlaStatus.CANCELLED
    assert without_deadline.remaining_seconds == 0

    with_deadline = compute_sla_snapshot("CANCELLED", now + timedelta(hours=20), now=now)
    assert with_deadline.sla_status == SlaStatus.CANCELLED
    assert with_deadline.remaining_seconds == 0


def test_pilot_request_read_model_uses_strict_pilot_status_enum_with_cancelled() -> None:
    col_type = PilotRequestReadModel.__table__.c.status.type
    assert col_type.enum_class is PilotStatus
    assert "CANCELLED" in col_type.enums
