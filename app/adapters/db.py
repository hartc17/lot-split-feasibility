"""Database access. The app also runs without a database, with fewer checks."""

import os
from functools import lru_cache

from dotenv import load_dotenv
from sqlalchemy import Engine, create_engine

load_dotenv()

_CONNECT_TIMEOUT = 3  # seconds


@lru_cache(maxsize=1)
def get_engine() -> Engine | None:
    """Return the shared engine, or None when no database is configured."""
    url = os.environ.get("DATABASE_URL")
    if not url:
        return None
    return create_engine(
        url, pool_pre_ping=True, connect_args={"connect_timeout": _CONNECT_TIMEOUT}
    )
