from uuid import UUID
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.read_models import PilotRequestReadModel


async def get_by_id(db: AsyncSession, pilot_id: UUID) -> PilotRequestReadModel | None:
    return await db.get(PilotRequestReadModel, pilot_id)
