from datetime import datetime
import json
from uuid import UUID, uuid4
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

SLA_BREACH_WARNING_ACTION = "SLA_BREACH_WARNING"


async def has_sla_warning_been_logged(
    db: AsyncSession,
    pilot_id: UUID,
    threshold_hours: int,
) -> bool:
    """Fallback deduplication check against `audit_logs` when Redis is unavailable."""
    result = await db.execute(
        text(
            """
            SELECT 1
            FROM public.audit_logs
            WHERE entity_type = 'PilotRequest'
              AND entity_id = :pilot_id
              AND action = :action
              AND metadata ->> 'threshold_hours' = :threshold_hours
            LIMIT 1
            """
        ),
        {
            "pilot_id": str(pilot_id),
            "action": SLA_BREACH_WARNING_ACTION,
            "threshold_hours": str(threshold_hours),
        },
    )
    return result.first() is not None


async def log_sla_warning_audit(
    db: AsyncSession,
    *,
    pilot_id: UUID,
    actor_id: UUID,
    threshold_hours: int,
    remaining_seconds: int,
    curation_deadline_at: datetime,
    slack_sent: bool,
    email_sent: bool,
) -> None:
    new_state = json.dumps(
        {
            "threshold_hours": threshold_hours,
            "remaining_seconds": remaining_seconds,
            "curation_deadline_at": curation_deadline_at.isoformat(),
        }
    )
    metadata = json.dumps(
        {
            "actor_type": "SYSTEM",
            "threshold_hours": threshold_hours,
            "remaining_seconds": remaining_seconds,
            "curation_deadline_at": curation_deadline_at.isoformat(),
            "slack_sent": slack_sent,
            "email_sent": email_sent,
        }
    )
    await db.execute(
        text(
            """
            INSERT INTO public.audit_logs
              (id, entity_type, entity_id, action, actor_id, actor_role, new_state, metadata)
            VALUES
              (:id, 'PilotRequest', :entity_id, :action, :actor_id, 'SYSTEM', CAST(:new_state AS jsonb), CAST(:metadata AS jsonb))
            """
        ),
        {
            "id": str(uuid4()),
            "entity_id": str(pilot_id),
            "action": SLA_BREACH_WARNING_ACTION,
            "actor_id": str(actor_id),
            "new_state": new_state,
            "metadata": metadata,
        },
    )
    await db.commit()
