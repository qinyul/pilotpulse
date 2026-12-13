from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes.curation import router as curation_router
from app.api.routes.health import router as health_router
from app.api.routes.sla import router as sla_router
from app.core.config import get_settings
from app.core.db import dispose_engine
from app.core.redis import close_redis
from app.core.scheduler import start_scheduler, stop_scheduler


@asynccontextmanager
async def lifespan(_app: FastAPI):
    start_scheduler()
    yield
    stop_scheduler()
    await close_redis()
    await dispose_engine()


def create_app() -> FastAPI:
    settings = get_settings()

    app = FastAPI(
        title="PilotPulse Matching & Curation Service",
        version="0.1.0",
        description="Read-replica FastAPI service for 48-hour curation, talent matching, and SLA monitoring.",
        docs_url="/docs",
        openapi_url="/openapi.json",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=[settings.CORS_ORIGIN],
        allow_credentials=True,
        allow_methods=["GET", "POST", "OPTIONS"],
        allow_headers=["*"],
    )

    app.include_router(health_router)
    app.include_router(curation_router)
    app.include_router(sla_router)

    return app


app = create_app()
