from fastapi import APIRouter, Depends, status
from fastapi.responses import JSONResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import get_db
from app.schemas.curation import HealthResponse
from app.services import health_service

router = APIRouter(tags=["Health"])


async def _build_health_response(db: AsyncSession) -> HealthResponse | JSONResponse:
    payload, db_ok = await health_service.get_health_status(db)
    if not db_ok:
        return JSONResponse(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            content=payload.model_dump(mode="json"),
        )
    return payload


@router.get("/health", response_model=HealthResponse)
async def health(db: AsyncSession = Depends(get_db)) -> HealthResponse | JSONResponse:
    return await _build_health_response(db)


@router.get("/internal/health", response_model=HealthResponse)
async def internal_health(db: AsyncSession = Depends(get_db)) -> HealthResponse | JSONResponse:
    return await _build_health_response(db)
