from collections.abc import Sequence
from uuid import UUID
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.read_models import PilotRequestReadModel, PilotStatus


async def get_by_id(db: AsyncSession, pilot_id: UUID) -> PilotRequestReadModel | None:
    return await db.get(PilotRequestReadModel, pilot_id)


async def list_open_curating_pilots(db: AsyncSession) -> Sequence[PilotRequestReadModel]:
    result = await db.execute(
        select(PilotRequestReadModel)
        .where(
            PilotRequestReadModel.status == PilotStatus.CURATING,
            PilotRequestReadModel.curation_deadline_at.is_not(None),
        )
        .order_by(PilotRequestReadModel.curation_deadline_at.asc())
    )
    return result.scalars().all()
