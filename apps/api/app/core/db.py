from contextlib import contextmanager
import threading

import psycopg
from psycopg.rows import dict_row
from sqlalchemy import event
from sqlalchemy.exc import DisconnectionError
from sqlalchemy.pool import QueuePool

from app.core.config import DATABASE_URL

_pool_lock = threading.Lock()
_pool: QueuePool | None = None


def _get_pool() -> QueuePool:
    global _pool
    if _pool is not None:
        return _pool
    with _pool_lock:
        if _pool is not None:
            return _pool
        if not DATABASE_URL:
            raise RuntimeError("DATABASE_URL is required")
        pool = QueuePool(
            creator=lambda: psycopg.connect(DATABASE_URL, row_factory=dict_row),
            pool_size=5,
            max_overflow=15,
            timeout=30,
            recycle=1800,
        )

        @event.listens_for(pool, "checkout")
        def _check_alive(dbapi_conn, _record, _proxy):
            if dbapi_conn.closed or dbapi_conn.broken:
                raise DisconnectionError()

        _pool = pool
        return _pool


def close_pool() -> None:
    global _pool
    with _pool_lock:
        if _pool is not None:
            _pool.dispose()
            _pool = None


@contextmanager
def get_connection():
    conn = _get_pool().connect()
    try:
        yield conn
        # Preserve psycopg.connect() auto-commit contract for callers that omit conn.commit().
        conn.commit()
    except Exception:
        raw = getattr(conn, "driver_connection", None)
        if raw is not None and (raw.closed or raw.broken):
            conn.invalidate()
        else:
            conn.rollback()
        raise
    finally:
        conn.close()
