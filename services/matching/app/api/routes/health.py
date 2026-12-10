from datetime import datetime, timezone
from fastapi import APIRouter, Depends, status
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import get_db
from app.schemas.curation import HealthResponse

router = APIRouter(tags=["Health"])


async def _check_health(db: AsyncSession) -> HealthResponse | JSONResponse:
    db_status = "ok"
    try:
        await db.execute(text("SELECT 1"))
    except Exception:
        db_status = "unavailable"

    payload = HealthResponse(
        status="ok" if db_status == "ok" else "degraded",
        service="pilotpulse-matching",
        database=db_status,
        read_only=True,
        timestamp=datetime.now(timezone.utc),
    )

    if db_status != "ok":
        return JSONResponse(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            content=payload.model_dump(mode="json"),
        )

    return payload


@router.get("/health", response_model=HealthResponse)
async def health(db: AsyncSession = Depends(get_db)) -> HealthResponse | JSONResponse:
    return await _check_health(db)


@router.get("/internal/health", response_model=HealthResponse)
async def internal_health(db: AsyncSession = Depends(get_db)) -> HealthResponse | JSONResponse:
    return await _check_health(db)
