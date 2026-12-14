import html
import logging
import httpx

from app.core.config import Settings
from app.services.sla_alerts import SlaAlertPayload

logger = logging.getLogger(__name__)

RESEND_EMAILS_URL = "https://api.resend.com/emails"
NOTIFIER_TIMEOUT_SECONDS = 5.0


async def _post_json(
    url: str,
    *,
    json_body: dict[str, object],
    headers: dict[str, str] | None = None,
    http_client: httpx.AsyncClient | None = None,
) -> None:
    if http_client is not None:
        response = await http_client.post(url, json=json_body, headers=headers)
        response.raise_for_status()
        return

    async with httpx.AsyncClient(timeout=NOTIFIER_TIMEOUT_SECONDS) as client:
        response = await client.post(url, json=json_body, headers=headers)
        response.raise_for_status()


async def send_slack_sla_warning(
    webhook_url: str | None,
    payload: SlaAlertPayload,
    http_client: httpx.AsyncClient | None = None,
) -> bool:
    """Send an async Slack webhook notification for an SLA threshold warning."""
    if not webhook_url:
        logger.warning(
            "SLACK_WEBHOOK_URL unset; skipping Slack SLA warning for pilot %s (%sh)",
            payload.pilot_id,
            payload.threshold_hours,
        )
        return False

    body: dict[str, object] = {
        "text": (
            f":warning: *PilotPulse SLA Warning ({payload.threshold_hours}h threshold)*\n"
            f"• *Pilot:* {payload.pilot_title} (`{payload.pilot_id}`)\n"
            f"• *Remaining:* {payload.remaining_hours}h {payload.remaining_minutes}m\n"
            f"• *Deadline (UTC):* {payload.curation_deadline_at.isoformat()}"
        )
    }

    try:
        await _post_json(webhook_url, json_body=body, http_client=http_client)
        return True
    except Exception:
        logger.exception(
            "Failed to send Slack SLA warning for pilot %s (%sh)",
            payload.pilot_id,
            payload.threshold_hours,
        )
        return False


async def send_ops_email_sla_warning(
    settings: Settings,
    payload: SlaAlertPayload,
    http_client: httpx.AsyncClient | None = None,
) -> bool:
    """Send an Ops SLA alert email via the Resend REST API."""
    if not settings.RESEND_API_KEY or not settings.OPS_ALERT_EMAIL:
        logger.warning(
            "RESEND_API_KEY or OPS_ALERT_EMAIL unset; skipping Resend SLA email for pilot %s (%sh)",
            payload.pilot_id,
            payload.threshold_hours,
        )
        return False

    safe_title = html.escape(payload.pilot_title)
    subject = (
        f"[PilotPulse SLA {payload.threshold_hours}h Warning] "
        f"{payload.pilot_title} ({payload.remaining_hours}h {payload.remaining_minutes}m left)"
    )
    html_body = (
        f"<h2>PilotPulse 48-Hour Curation SLA Warning ({payload.threshold_hours}h)</h2>"
        f"<p><strong>Pilot:</strong> {safe_title} (<code>{payload.pilot_id}</code>)</p>"
        f"<p><strong>Remaining:</strong> {payload.remaining_hours}h {payload.remaining_minutes}m</p>"
        f"<p><strong>Deadline (UTC):</strong> {payload.curation_deadline_at.isoformat()}</p>"
    )

    try:
        await _post_json(
            RESEND_EMAILS_URL,
            headers={"Authorization": f"Bearer {settings.RESEND_API_KEY}"},
            json_body={
                "from": settings.RESEND_FROM_EMAIL,
                "to": [settings.OPS_ALERT_EMAIL],
                "subject": subject,
                "html": html_body,
            },
            http_client=http_client,
        )
        return True
    except Exception:
        logger.exception(
            "Failed to send Resend Ops SLA email for pilot %s (%sh)",
            payload.pilot_id,
            payload.threshold_hours,
        )
        return False
