from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock
from uuid import UUID
import httpx
from redis.exceptions import RedisError

from app.core.config import Settings
from app.services.notifiers import send_ops_email_sla_warning, send_slack_sla_warning
from app.services.sla_alert_worker import run_sla_alert_check
from app.services.sla_alerts import SlaAlertPayload, determine_due_alert_threshold


def _make_pilot(idx: int, deadline: datetime) -> SimpleNamespace:
    return SimpleNamespace(
        id=UUID(f"22222222-2222-4222-8222-22222222220{idx}"),
        created_by_id=UUID(f"33333333-3333-4333-8333-33333333330{idx}"),
        title=f"Pilot Request #{idx}",
        status="CURATING",
        curation_deadline_at=deadline,
    )


def _mock_pilots_query(read_db: AsyncMock, pilots: list[SimpleNamespace]) -> None:
    scalars = MagicMock()
    scalars.all.return_value = pilots
    result = MagicMock()
    result.scalars.return_value = scalars
    read_db.execute.return_value = result


def test_determine_due_alert_threshold() -> None:
    assert determine_due_alert_threshold(25 * 3600) is None
    assert determine_due_alert_threshold(24 * 3600) == 24
    assert determine_due_alert_threshold(15 * 3600) == 24
    assert determine_due_alert_threshold(12 * 3600) == 12
    assert determine_due_alert_threshold(5 * 3600) == 12
    assert determine_due_alert_threshold(2 * 3600) == 2
    assert determine_due_alert_threshold(0) == 2


async def test_worker_fires_24h_12h_2h_alerts_and_writes_audit_logs() -> None:
    now = datetime(2026, 12, 13, 12, 0, 0, tzinfo=timezone.utc)
    pilots = [
        _make_pilot(1, now + timedelta(hours=23)),  # 24h tier
        _make_pilot(2, now + timedelta(hours=11)),  # 12h tier
        _make_pilot(3, now + timedelta(hours=1)),  # 2h tier
        _make_pilot(4, now + timedelta(hours=36)),  # >24h -> no alert
    ]

    read_db = AsyncMock()
    write_db = AsyncMock()
    redis = AsyncMock()
    redis.set.return_value = True
    _mock_pilots_query(read_db, pilots)

    slack_mock = AsyncMock(return_value=True)
    email_mock = AsyncMock(return_value=True)
    settings = Settings(
        SLA_ALERT_WORKER_ENABLED=False,
        SLACK_WEBHOOK_URL="https://hooks.slack.com/services/test",
        OPS_ALERT_EMAIL="ops@pilotpulse.dev",
        RESEND_API_KEY="re_test_key",
    )

    summary = await run_sla_alert_check(
        read_db=read_db,
        write_db=write_db,
        redis=redis,
        now=now,
        settings=settings,
        slack_sender=slack_mock,
        email_sender=email_mock,
    )

    assert summary.checked == 4
    assert summary.alerts_sent == 3
    assert summary.skipped_duplicate == 0
    assert summary.errors == 0
    assert slack_mock.await_count == 3
    assert email_mock.await_count == 3
    assert write_db.commit.await_count == 3

    thresholds = [call.args[1].threshold_hours for call in slack_mock.await_args_list]
    assert thresholds == [24, 12, 2]


async def test_worker_skips_duplicate_when_redis_dedupe_key_exists() -> None:
    now = datetime(2026, 12, 13, 12, 0, 0, tzinfo=timezone.utc)
    read_db = AsyncMock()
    write_db = AsyncMock()
    redis = AsyncMock()
    redis.set.return_value = False  # Already sent
    _mock_pilots_query(read_db, [_make_pilot(1, now + timedelta(hours=10))])

    slack_mock = AsyncMock(return_value=True)
    email_mock = AsyncMock(return_value=True)

    summary = await run_sla_alert_check(
        read_db=read_db,
        write_db=write_db,
        redis=redis,
        now=now,
        slack_sender=slack_mock,
        email_sender=email_mock,
    )

    assert summary.checked == 1
    assert summary.alerts_sent == 0
    assert summary.skipped_duplicate == 1
    slack_mock.assert_not_awaited()
    email_mock.assert_not_awaited()
    write_db.commit.assert_not_awaited()


async def test_worker_continues_when_notifier_raises_and_degrades_on_redis_error() -> None:
    now = datetime(2026, 12, 13, 12, 0, 0, tzinfo=timezone.utc)
    pilots = [
        _make_pilot(1, now + timedelta(hours=1)),
        _make_pilot(2, now + timedelta(hours=10)),
    ]

    read_db = AsyncMock()
    write_db = AsyncMock()
    redis = AsyncMock()
    redis.set.side_effect = RedisError("Redis unavailable")

    # 1st execute: list_open_curating_pilots; 2nd & 3rd execute: audit_logs fallback dedupe (not found)
    pilots_scalars = MagicMock()
    pilots_scalars.all.return_value = pilots
    pilots_res = MagicMock()
    pilots_res.scalars.return_value = pilots_scalars

    not_found_res = MagicMock()
    not_found_res.first.return_value = None
    read_db.execute.side_effect = [pilots_res, not_found_res, not_found_res]

    slack_mock = AsyncMock(side_effect=[RuntimeError("Slack 500"), True])
    email_mock = AsyncMock(return_value=True)

    summary = await run_sla_alert_check(
        read_db=read_db,
        write_db=write_db,
        redis=redis,
        now=now,
        slack_sender=slack_mock,
        email_sender=email_mock,
    )

    assert summary.checked == 2
    assert summary.alerts_sent == 2
    assert summary.errors == 0
    assert slack_mock.await_count == 2
    assert email_mock.await_count == 2
    assert write_db.commit.await_count == 2


async def test_worker_releases_redis_dedupe_lock_when_both_channels_fail() -> None:
    now = datetime(2026, 12, 13, 12, 0, 0, tzinfo=timezone.utc)
    read_db = AsyncMock()
    write_db = AsyncMock()
    redis = AsyncMock()
    redis.set.return_value = True
    _mock_pilots_query(read_db, [_make_pilot(1, now + timedelta(hours=1))])

    settings = Settings(
        SLA_ALERT_WORKER_ENABLED=False,
        SLACK_WEBHOOK_URL="https://hooks.slack.com/services/test",
        OPS_ALERT_EMAIL="ops@pilotpulse.dev",
        RESEND_API_KEY="re_test_key",
    )

    summary = await run_sla_alert_check(
        read_db=read_db,
        write_db=write_db,
        redis=redis,
        now=now,
        settings=settings,
        slack_sender=AsyncMock(return_value=False),
        email_sender=AsyncMock(return_value=False),
    )

    assert summary.alerts_sent == 0
    assert summary.errors == 1
    redis.delete.assert_awaited_once()
    write_db.commit.assert_not_awaited()


async def test_worker_rolls_back_write_db_on_audit_error_and_continues() -> None:
    now = datetime(2026, 12, 13, 12, 0, 0, tzinfo=timezone.utc)
    read_db = AsyncMock()
    write_db = AsyncMock()
    write_db.execute.side_effect = [RuntimeError("DB timeout"), None]
    redis = AsyncMock()
    redis.set.return_value = True
    _mock_pilots_query(
        read_db,
        [
            _make_pilot(1, now + timedelta(hours=1)),
            _make_pilot(2, now + timedelta(hours=10)),
        ],
    )

    summary = await run_sla_alert_check(
        read_db=read_db,
        write_db=write_db,
        redis=redis,
        now=now,
        slack_sender=AsyncMock(return_value=True),
        email_sender=AsyncMock(return_value=True),
    )

    assert summary.checked == 2
    assert summary.alerts_sent == 1
    assert summary.errors == 1
    write_db.rollback.assert_awaited_once()


async def test_notifiers_handle_unset_config_http_500_and_html_escaping() -> None:
    payload = SlaAlertPayload(
        pilot_id=UUID("22222222-2222-4222-8222-222222222201"),
        pilot_title='<script>alert("xss")</script> Pilot',
        threshold_hours=2,
        remaining_hours=1,
        remaining_minutes=30,
        remaining_seconds=5400,
        curation_deadline_at=datetime(2026, 12, 13, 13, 30, 0, tzinfo=timezone.utc),
    )

    # Unset config returns False cleanly
    assert await send_slack_sla_warning(None, payload) is False
    assert (
        await send_ops_email_sla_warning(
            Settings(SLA_ALERT_WORKER_ENABLED=False, RESEND_API_KEY=None, OPS_ALERT_EMAIL=None),
            payload,
        )
        is False
    )

    # HTTP 500 returns False without raising
    failing_client = AsyncMock(spec=httpx.AsyncClient)
    failing_resp = MagicMock()
    failing_resp.raise_for_status.side_effect = httpx.HTTPStatusError(
        "500", request=MagicMock(), response=MagicMock()
    )
    failing_client.post.return_value = failing_resp
    assert (
        await send_slack_sla_warning(
            "https://hooks.slack.com/services/test", payload, http_client=failing_client
        )
        is False
    )

    # Resend email escapes HTML in pilot_title
    ok_client = AsyncMock(spec=httpx.AsyncClient)
    ok_resp = MagicMock()
    ok_resp.raise_for_status.return_value = None
    ok_client.post.return_value = ok_resp

    sent = await send_ops_email_sla_warning(
        Settings(
            SLA_ALERT_WORKER_ENABLED=False,
            RESEND_API_KEY="re_test",
            OPS_ALERT_EMAIL="ops@pilotpulse.dev",
        ),
        payload,
        http_client=ok_client,
    )
    assert sent is True
    sent_html = ok_client.post.call_args.kwargs["json"]["html"]
    assert "<script>" not in sent_html
    assert "&lt;script&gt;" in sent_html
