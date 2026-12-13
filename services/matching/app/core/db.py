from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)
from sqlalchemy.orm import DeclarativeBase

from app.core.config import get_settings


class Base(DeclarativeBase):
    """Declarative base for read-only ORM mappings (no DDL/migrations run here)."""


def create_read_only_engine() -> AsyncEngine:
    settings = get_settings()
    return create_async_engine(
        settings.replica_dsn,
        pool_size=settings.DB_POOL_SIZE,
        max_overflow=settings.DB_MAX_OVERFLOW,
        pool_pre_ping=True,
        connect_args={
            "server_settings": {
                "default_transaction_read_only": "on",
            }
        },
    )


def create_audit_write_engine() -> AsyncEngine:
    settings = get_settings()
    return create_async_engine(
        settings.write_dsn,
        pool_size=2,
        max_overflow=2,
        pool_pre_ping=True,
    )


engine: AsyncEngine = create_read_only_engine()
audit_write_engine: AsyncEngine = create_audit_write_engine()

AsyncReadSessionLocal = async_sessionmaker(
    bind=engine,
    class_=AsyncSession,
    autoflush=False,
    expire_on_commit=False,
)

AsyncAuditWriteSessionLocal = async_sessionmaker(
    bind=audit_write_engine,
    class_=AsyncSession,
    autoflush=False,
    expire_on_commit=False,
)


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    """Yield an async read-only database session."""
    async with AsyncReadSessionLocal() as session:
        yield session


@asynccontextmanager
async def get_audit_write_session() -> AsyncGenerator[AsyncSession, None]:
    """Narrowly scoped write-capable session strictly for `audit_logs` inserts."""
    async with AsyncAuditWriteSessionLocal() as session:
        yield session


async def dispose_engine() -> None:
    await engine.dispose()
    await audit_write_engine.dispose()
