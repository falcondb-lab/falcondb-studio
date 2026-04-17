"""In-process registry of open PostgreSQL connections.

Connections are keyed by a random UUID returned to the client. The client then
passes the id on subsequent requests (as a path or query parameter) so the
backend can re-use the established connection without requiring the user to
re-enter credentials each time.

This registry is intentionally simple and lives inside the FastAPI process --
it's not meant to be shared across workers. For multi-worker deployments a
shared store (Redis, etc.) or a persistent connection pool configuration would
be required.
"""
from __future__ import annotations

import threading
import uuid
from dataclasses import dataclass, field
from time import time

import psycopg
from psycopg import Connection

from app.models import ConnectionInfo


@dataclass
class ManagedConnection:
    id: str
    info: ConnectionInfo
    conn: Connection
    server_version: str
    created_at: float = field(default_factory=time)
    last_used_at: float = field(default_factory=time)


class ConnectionRegistry:
    def __init__(self) -> None:
        self._lock = threading.RLock()
        self._connections: dict[str, ManagedConnection] = {}

    def open(self, info: ConnectionInfo) -> ManagedConnection:
        kwargs: dict[str, object] = {
            "host": info.host,
            "port": info.port,
            "dbname": info.database,
            "user": info.user,
            "password": info.password,
            "connect_timeout": 10,
            "autocommit": True,
        }
        if info.ssl:
            kwargs["sslmode"] = "require"

        conn = psycopg.connect(**kwargs)  # type: ignore[arg-type]
        server_version = str(conn.info.server_version)

        managed = ManagedConnection(
            id=uuid.uuid4().hex,
            info=info,
            conn=conn,
            server_version=server_version,
        )
        with self._lock:
            self._connections[managed.id] = managed
        return managed

    def get(self, connection_id: str) -> ManagedConnection:
        with self._lock:
            mc = self._connections.get(connection_id)
        if mc is None:
            raise KeyError(connection_id)
        mc.last_used_at = time()
        # Re-open if the underlying connection was closed.
        if mc.conn.closed:
            mc.conn = psycopg.connect(  # type: ignore[assignment]
                host=mc.info.host,
                port=mc.info.port,
                dbname=mc.info.database,
                user=mc.info.user,
                password=mc.info.password,
                connect_timeout=10,
                autocommit=True,
                **({"sslmode": "require"} if mc.info.ssl else {}),
            )
        return mc

    def close(self, connection_id: str) -> bool:
        with self._lock:
            mc = self._connections.pop(connection_id, None)
        if mc is None:
            return False
        try:
            mc.conn.close()
        except Exception:
            pass
        return True

    def list(self) -> list[ManagedConnection]:
        with self._lock:
            return list(self._connections.values())

    def close_all(self) -> None:
        with self._lock:
            conns = list(self._connections.values())
            self._connections.clear()
        for mc in conns:
            try:
                mc.conn.close()
            except Exception:
                pass


registry = ConnectionRegistry()
