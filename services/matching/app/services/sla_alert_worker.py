from collections.abc import Awaitable, Callable
from datetime import datetime, timezone
import logging
from uuid import UUID
from redis.asyncio import Redis
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.repositories import audit_repository, pilot_repository, sla_cache_repository
from app.services.notifiers import send_ops_email_sla_warning, send_slack_sla_warning
from app.services.sla import compute_sla_snapshot
from app.services.sla_alerts import (
    SLA_ALERT_DEDUPE_TTL_SECONDS,
    SlaAlertPayload,
    SlaAlertRunSummary,
    determine_due_alert_threshold,
)

logger = logging.getLogger(__name__)

SlackSender = Callable[[str | None, SlaAlertPayload], Awaitable[bool]]
EmailSender = Callable[[Settings, SlaAlertPayload], Awaitable[bool]]


def _resolve_status_str(status: object) -> str:
    return status.value if hasattr(status, "value") else str(status)


def _resolve_actor_id(cfg: Settings, fallback_user_id: UUID) -> UUID:
    if cfg.SYSTEM_ACTOR_USER_ID:
        return UUID(cfg.SYSTEM_ACTOR_USER_ID)
    return fallback_user_id


def _has_configured_channel(cfg: Settings) -> bool:
    return bool(cfg.SLACK_WEBHOOK_URL or (cfg.RESEND_API_KEY and cfg.OPS_ALERT_EMAIL))


async def run_sla_alert_check(
    read_db: AsyncSession,
    write_db: AsyncSession,
    redis: Redis | None,
    *,
    now: datetime | None = None,
    settings: Settings | None = None,
    slack_sender: SlackSender = send_slack_sla_warning,
    email_sender: EmailSender = send_ops_email_sla_warning,
) -> SlaAlertRunSummary:
    """Scan open CURATING pilots and dispatch idempotent 24h / 12h / 2h SLA warnings."""
    cfg = settings or get_settings()
    now_utc = now if now is not None else datetime.now(timezone.utc)

    pilots = await pilot_repository.list_open_curating_pilots(read_db)
    checked = 0
    alerts_sent = 0
    skipped_duplicate = 0
    errors = 0

    for pilot in pilots:
        checked += 1
        try:
            snapshot = compute_sla_snapshot(
                pilot_status=_resolve_status_str(pilot.status),
                curation_deadline_at=pilot.curation_deadline_at,
                now=now_utc,
                warning_threshold_hours=cfg.SLA_APPROACHING_THRESHOLD_HOURS,
            )
            if snapshot.curation_deadline_at is None:
                continue

            threshold = determine_due_alert_threshold(
                snapshot.remaining_seconds,
                cfg.SLA_ALERT_THRESHOLDS_HOURS,
            )
            if threshold is None:
                continue

            claimed = await sla_cache_repository.acquire_alert_dedupe_lock(
                redis=redis,
                pilot_id=pilot.id,
                threshold_hours=threshold,
                ttl_seconds=SLA_ALERT_DEDUPE_TTL_SECONDS,
            )
            if claimed is False:
                skipped_duplicate += 1
                continue

            if claimed is None:
                already_logged = await audit_repository.has_sla_warning_been_logged(
                    read_db,
                    pilot_id=pilot.id,
                    threshold_hours=threshold,
                )
                if already_logged:
                    skipped_duplicate += 1
                    continue

            payload = SlaAlertPayload(
                pilot_id=pilot.id,
                pilot_title=pilot.title,
                threshold_hours=threshold,
                remaining_hours=snapshot.remaining_hours,
                remaining_minutes=snapshot.remaining_minutes,
                remaining_seconds=snapshot.remaining_seconds,
                curation_deadline_at=snapshot.curation_deadline_at,
            )

            try:
                slack_sent = await slack_sender(cfg.SLACK_WEBHOOK_URL, payload)
            except Exception:
                logger.exception("Slack notifier raised unexpectedly for pilot %s", pilot.id)
                slack_sent = False

            try:
                email_sent = await email_sender(cfg, payload)
            except Exception:
                logger.exception("Email notifier raised unexpectedly for pilot %s", pilot.id)
                email_sent = False

            if not slack_sent and not email_sent:
                if claimed is True and _has_configured_channel(cfg):
                    await sla_cache_repository.release_alert_dedupe_lock(
                        redis=redis,
                        pilot_id=pilot.id,
                        threshold_hours=threshold,
                    )
                errors += 1
                continue

            await audit_repository.log_sla_warning_audit(
                write_db,
                pilot_id=pilot.id,
                actor_id=_resolve_actor_id(cfg, pilot.created_by_id),
                threshold_hours=threshold,
                remaining_seconds=snapshot.remaining_seconds,
                curation_deadline_at=snapshot.curation_deadline_at,
                slack_sent=slack_sent,
                email_sent=email_sent,
            )
            alerts_sent += 1
        except Exception:
            await write_db.rollback()
            errors += 1
            logger.exception("Error processing SLA alert check for pilot %s", pilot.id)

    summary = SlaAlertRunSummary(
        checked=checked,
        alerts_sent=alerts_sent,
        skipped_duplicate=skipped_duplicate,
        errors=errors,
    )
    logger.info(
        "SLA alert check finished: checked=%d alerts_sent=%d skipped_duplicate=%d errors=%d",
        summary.checked,
        summary.alerts_sent,
        summary.skipped_duplicate,
        summary.errors,
    )
    return summary
