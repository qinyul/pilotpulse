from collections.abc import Sequence
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.read_models import TalentProfileReadModel


async def list_paginated(
    db: AsyncSession,
    limit: int,
    offset: int,
) -> Sequence[TalentProfileReadModel]:
    result = await db.execute(
        select(TalentProfileReadModel)
        .order_by(TalentProfileReadModel.updated_at.desc())
        .limit(limit)
        .offset(offset)
    )
    return result.scalars().all()


async def list_available(db: AsyncSession) -> Sequence[TalentProfileReadModel]:
    result = await db.execute(
        select(TalentProfileReadModel).where(TalentProfileReadModel.is_available.is_(True))
    )
    return result.scalars().all()
