from functools import lru_cache
from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

from app.services.sla_alerts import DEFAULT_ALERT_THRESHOLDS_HOURS


def normalize_asyncpg_url(url: str) -> str:
    """Ensure PostgreSQL URLs use the SQLAlchemy asyncpg driver."""
    if url.startswith("postgresql+asyncpg://"):
        return url
    if url.startswith("postgresql://"):
        return url.replace("postgresql://", "postgresql+asyncpg://", 1)
    if url.startswith("postgres://"):
        return url.replace("postgres://", "postgresql+asyncpg://", 1)
    return url


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    APP_ENV: str = "development"
    LOG_LEVEL: str = "info"
    CORS_ORIGIN: str = "http://localhost:3000"

    DATABASE_URL: str = "postgresql://pilotpulse:pilotpulse_dev_password@localhost:5432/pilotpulse"
    DATABASE_REPLICA_URL: str | None = None
    DATABASE_WRITE_URL: str | None = None
    DB_POOL_SIZE: int = 5
    DB_MAX_OVERFLOW: int = 10

    SUPABASE_JWT_SECRET: str = "your-supabase-jwt-secret"
    SUPABASE_JWKS_URL: str | None = None
    JWT_ALGORITHM: str = "HS256"
    INTERNAL_SERVICE_KEY: str = "change-me-internal-service-key"

    REDIS_URL: str = "redis://localhost:6379/0"
    SLA_APPROACHING_THRESHOLD_HOURS: int = 12
    SLA_ALERT_WORKER_ENABLED: bool = True
    SLA_ALERT_POLL_INTERVAL_MINUTES: int = 15
    SLA_ALERT_THRESHOLDS_HOURS: tuple[int, ...] = DEFAULT_ALERT_THRESHOLDS_HOURS
    SLACK_WEBHOOK_URL: str | None = None
    OPS_ALERT_EMAIL: str | None = None
    RESEND_API_KEY: str | None = None
    RESEND_FROM_EMAIL: str = "alerts@pilotpulse.dev"
    SYSTEM_ACTOR_USER_ID: str | None = None

    @model_validator(mode="after")
    def validate_production_secrets(self) -> "Settings":
        if self.APP_ENV == "production" and self.SUPABASE_JWT_SECRET == "your-supabase-jwt-secret":
            raise ValueError("SUPABASE_JWT_SECRET must be set to a non-placeholder value in production")
        return self

    @property
    def replica_dsn(self) -> str:
        raw = self.DATABASE_REPLICA_URL or self.DATABASE_URL
        return normalize_asyncpg_url(raw)

    @property
    def write_dsn(self) -> str:
        raw = self.DATABASE_WRITE_URL or self.DATABASE_URL
        return normalize_asyncpg_url(raw)


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
