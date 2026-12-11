from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, status
from redis.asyncio import Redis
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import get_db
from app.core.redis import get_redis
from app.core.security import CurrentUser, require_roles
from app.schemas.curation import PilotSlaOut
from app.services.matching_service import PilotNotFoundError
from app.services.sla_service import get_pilot_sla

router = APIRouter(prefix="/api/pilots", tags=["Curation SLA"])


@router.get("/{pilot_id}/sla", response_model=PilotSlaOut)
async def read_pilot_sla(
    pilot_id: UUID,
    _user: CurrentUser = Depends(require_roles("ADMIN")),
    db: AsyncSession = Depends(get_db),
    redis: Redis = Depends(get_redis),
) -> PilotSlaOut:
    try:
        return await get_pilot_sla(db=db, redis=redis, pilot_id=pilot_id)
    except PilotNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Pilot request not found",
        ) from exc
