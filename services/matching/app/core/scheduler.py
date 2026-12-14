import logging
from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.interval import IntervalTrigger

from app.core.config import get_settings
from app.core.db import AsyncReadSessionLocal, get_audit_write_session
from app.core.redis import get_redis
from app.services.sla_alert_worker import run_sla_alert_check

logger = logging.getLogger(__name__)

_scheduler: AsyncIOScheduler | None = None


async def _scheduled_sla_alert_job() -> None:
    async with AsyncReadSessionLocal() as read_db, get_audit_write_session() as write_db:
        redis = get_redis()
        await run_sla_alert_check(read_db=read_db, write_db=write_db, redis=redis)


def start_scheduler() -> AsyncIOScheduler | None:
    global _scheduler
    settings = get_settings()

    if not settings.SLA_ALERT_WORKER_ENABLED:
        logger.info("SLA alert background worker is disabled (SLA_ALERT_WORKER_ENABLED=false)")
        return None

    if settings.APP_ENV == "production" and (
        not settings.SLACK_WEBHOOK_URL
        or not settings.OPS_ALERT_EMAIL
        or not settings.RESEND_API_KEY
    ):
        logger.warning(
            "Production SLA alert worker started with missing SLACK_WEBHOOK_URL, OPS_ALERT_EMAIL, or RESEND_API_KEY"
        )

    if _scheduler is None:
        _scheduler = AsyncIOScheduler()
        _scheduler.add_job(
            _scheduled_sla_alert_job,
            trigger=IntervalTrigger(minutes=settings.SLA_ALERT_POLL_INTERVAL_MINUTES),
            id="sla_breach_warning_check",
            max_instances=1,
            coalesce=True,
            replace_existing=True,
        )
        _scheduler.start()
        logger.info(
            "Started SLA alert scheduler (interval=%d min)",
            settings.SLA_ALERT_POLL_INTERVAL_MINUTES,
        )

    return _scheduler


def stop_scheduler() -> None:
    global _scheduler
    if _scheduler is not None:
        _scheduler.shutdown(wait=False)
        _scheduler = None
        logger.info("Stopped SLA alert scheduler")
