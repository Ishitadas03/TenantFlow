import os
from collections.abc import AsyncIterator
from functools import lru_cache
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.pool import NullPool

from app.core.config import get_settings


def normalize_async_database_url(url: str) -> tuple[str, dict[str, object]]:
    """Normalize standard postgres:// URLs (e.g. Neon) for SQLAlchemy + asyncpg."""
    normalized = url
    if normalized.startswith("postgres://"):
        normalized = "postgresql+asyncpg://" + normalized[len("postgres://") :]
    elif normalized.startswith("postgresql://"):
        normalized = "postgresql+asyncpg://" + normalized[len("postgresql://") :]

    parts = urlsplit(normalized)
    if not parts.query:
        return normalized, {}

    connect_args: dict[str, object] = {}
    filtered_query: list[tuple[str, str]] = []
    for key, value in parse_qsl(parts.query, keep_blank_values=True):
        if key == "sslmode":
            if value != "disable":
                connect_args["ssl"] = "require"
        elif key == "channel_binding":
            # asyncpg does not accept libpq's channel_binding parameter.
            continue
        else:
            filtered_query.append((key, value))

    rebuilt = urlunsplit(
        (parts.scheme, parts.netloc, parts.path, urlencode(filtered_query), parts.fragment)
    )
    return rebuilt, connect_args


@lru_cache
def get_engine() -> AsyncEngine:
    settings = get_settings()
    db_url, connect_args = normalize_async_database_url(settings.database_url)
    if settings.app_env == "test" or os.getenv("VERCEL") == "1":
        # Pytest uses separate event loops between tests, and Vercel Serverless Functions
        # run in ephemeral isolates where persistent connection pools can exhaust Postgres.
        return create_async_engine(db_url, poolclass=NullPool, connect_args=connect_args)
    return create_async_engine(db_url, pool_pre_ping=True, connect_args=connect_args)


@lru_cache
def get_session_factory() -> async_sessionmaker[AsyncSession]:
    return async_sessionmaker(get_engine(), expire_on_commit=False, class_=AsyncSession)


async def get_session() -> AsyncIterator[AsyncSession]:
    """Provide one explicit database transaction per API request."""
    async with get_session_factory()() as session:
        async with session.begin():
            yield session
