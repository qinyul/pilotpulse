from datetime import datetime, timezone


def ensure_utc(dt: datetime) -> datetime:
    """Normalize naive or offset-aware datetimes to timezone-aware UTC."""
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt.astimezone(timezone.utc)
