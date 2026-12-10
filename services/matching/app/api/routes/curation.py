from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import get_db
from app.core.security import CurrentUser, require_roles
from app.models.read_models import PilotRequestReadModel, TalentProfileReadModel
from app.schemas.curation import PilotSpecOut, TalentListOut, TalentProfileOut

router = APIRouter(prefix="/api/matching", tags=["Curation (Read-Only)"])


@router.get("/pilots/{pilot_id}", response_model=PilotSpecOut)
async def get_pilot_spec(
    pilot_id: UUID,
    _user: CurrentUser = Depends(require_roles("ADMIN")),
    db: AsyncSession = Depends(get_db),
) -> PilotSpecOut:
    result = await db.execute(
        select(PilotRequestReadModel).where(PilotRequestReadModel.id == pilot_id)
    )
    pilot = result.scalar_one_or_none()
    if pilot is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Pilot request not found",
        )
    return PilotSpecOut.model_validate(pilot)


@router.get("/talents", response_model=TalentListOut)
async def list_talents(
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    _user: CurrentUser = Depends(require_roles("ADMIN")),
    db: AsyncSession = Depends(get_db),
) -> TalentListOut:
    result = await db.execute(
        select(TalentProfileReadModel)
        .order_by(TalentProfileReadModel.updated_at.desc())
        .limit(limit)
        .offset(offset)
    )
    talents = result.scalars().all()
    return TalentListOut(
        data=[TalentProfileOut.model_validate(item) for item in talents],
        limit=limit,
        offset=offset,
    )
