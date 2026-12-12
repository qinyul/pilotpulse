from datetime import datetime, timezone
from sqlalchemy.ext.asyncio import AsyncSession

from app.repositories import health_repository
from app.schemas.curation import HealthResponse


async def get_health_status(db: AsyncSession) -> tuple[HealthResponse, bool]:
    db_ok = await health_repository.ping_database(db)
    payload = HealthResponse(
        status="ok" if db_ok else "degraded",
        service="pilotpulse-matching",
        database="ok" if db_ok else "unavailable",
        read_only=True,
        timestamp=datetime.now(timezone.utc),
    )
    return payload, db_ok
