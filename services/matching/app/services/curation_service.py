from uuid import UUID
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import PilotNotFoundError
from app.repositories import pilot_repository, talent_repository
from app.schemas.curation import PilotSpecOut, TalentListOut, TalentProfileOut


async def get_pilot_spec(db: AsyncSession, pilot_id: UUID) -> PilotSpecOut:
    pilot = await pilot_repository.get_by_id(db, pilot_id)
    if pilot is None:
        raise PilotNotFoundError(f"Pilot request {pilot_id} not found")
    return PilotSpecOut.model_validate(pilot)


async def list_talents(db: AsyncSession, limit: int, offset: int) -> TalentListOut:
    talents = await talent_repository.list_paginated(db, limit=limit, offset=offset)
    return TalentListOut(
        data=[TalentProfileOut.model_validate(item) for item in talents],
        limit=limit,
        offset=offset,
    )
