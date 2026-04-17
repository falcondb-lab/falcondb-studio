"""HTTP API for falcondb-studio."""
from __future__ import annotations

import logging
import time
from typing import Any

import psycopg
from fastapi import APIRouter, HTTPException
from psycopg import sql

from app.connections import ManagedConnection, registry
from app.models import (
    ColumnItem,
    ConnectionCreated,
    ConnectionInfo,
    ConnectionSummary,
    DatabaseItem,
    IndexItem,
    QueryRequest,
    QueryResult,
    SchemaItem,
    TableDetails,
    TableItem,
    TableRowsResponse,
)

logger = logging.getLogger(__name__)

router = APIRouter()


def _get(connection_id: str) -> ManagedConnection:
    try:
        return registry.get(connection_id)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail="Connection not found") from exc


def _rows_as_lists(
    description: Any, rows: list[tuple[Any, ...]]
) -> tuple[list[str], list[list[Any]]]:
    if description is None:
        return [], []
    columns = [d.name for d in description]
    return columns, [[_to_jsonable(v) for v in row] for row in rows]


def _to_jsonable(value: Any) -> Any:
    """Convert a Postgres value into something JSON-serialisable."""
    if value is None:
        return None
    if isinstance(value, bytes | bytearray | memoryview):
        try:
            return bytes(value).decode("utf-8")
        except UnicodeDecodeError:
            return f"<{len(bytes(value))} bytes>"
    if isinstance(value, list | tuple):
        return [_to_jsonable(v) for v in value]
    if isinstance(value, dict):
        return {str(k): _to_jsonable(v) for k, v in value.items()}
    if isinstance(value, bool | int | float | str):
        return value
    return str(value)


# ---------------------------------------------------------------------------
# Connection management
# ---------------------------------------------------------------------------


@router.post("/connections", response_model=ConnectionCreated)
def create_connection(info: ConnectionInfo) -> ConnectionCreated:
    try:
        mc = registry.open(info)
    except psycopg.OperationalError as exc:
        raise HTTPException(status_code=400, detail=str(exc).strip()) from exc
    except Exception as exc:  # pragma: no cover - defensive
        logger.exception("Failed to open connection")
        raise HTTPException(status_code=500, detail=str(exc)) from exc
    return ConnectionCreated(
        id=mc.id,
        host=mc.info.host,
        port=mc.info.port,
        database=mc.info.database,
        user=mc.info.user,
        server_version=mc.server_version,
    )


@router.get("/connections", response_model=list[ConnectionSummary])
def list_connections() -> list[ConnectionSummary]:
    return [
        ConnectionSummary(
            id=mc.id,
            host=mc.info.host,
            port=mc.info.port,
            database=mc.info.database,
            user=mc.info.user,
        )
        for mc in registry.list()
    ]


@router.delete("/connections/{connection_id}")
def close_connection(connection_id: str) -> dict[str, bool]:
    removed = registry.close(connection_id)
    if not removed:
        raise HTTPException(status_code=404, detail="Connection not found")
    return {"closed": True}


# ---------------------------------------------------------------------------
# Metadata browsing
# ---------------------------------------------------------------------------


@router.get("/connections/{connection_id}/databases", response_model=list[DatabaseItem])
def list_databases(connection_id: str) -> list[DatabaseItem]:
    mc = _get(connection_id)
    with mc.conn.cursor() as cur:
        cur.execute(
            """
            SELECT datname, datname = current_database() AS is_current
            FROM pg_database
            WHERE datistemplate = false
            ORDER BY datname
            """
        )
        rows = cur.fetchall()
    return [DatabaseItem(name=r[0], is_current=bool(r[1])) for r in rows]


@router.get("/connections/{connection_id}/schemas", response_model=list[SchemaItem])
def list_schemas(connection_id: str) -> list[SchemaItem]:
    mc = _get(connection_id)
    with mc.conn.cursor() as cur:
        cur.execute(
            """
            SELECT schema_name
            FROM information_schema.schemata
            WHERE schema_name NOT IN ('information_schema')
              AND schema_name NOT LIKE 'pg_%'
            ORDER BY schema_name
            """
        )
        rows = cur.fetchall()
    return [SchemaItem(name=r[0]) for r in rows]


_RELKIND_TO_NAME = {
    "r": "table",
    "v": "view",
    "m": "materialized_view",
    "f": "foreign_table",
    "p": "partitioned_table",
}


@router.get("/connections/{connection_id}/tables", response_model=list[TableItem])
def list_tables(connection_id: str, schema: str) -> list[TableItem]:
    mc = _get(connection_id)
    with mc.conn.cursor() as cur:
        cur.execute(
            """
            SELECT n.nspname, c.relname, c.relkind
            FROM pg_class c
            JOIN pg_namespace n ON n.oid = c.relnamespace
            WHERE n.nspname = %s
              AND c.relkind = ANY (%s)
            ORDER BY c.relname
            """,
            (schema, list(_RELKIND_TO_NAME.keys())),
        )
        rows = cur.fetchall()
    return [
        TableItem(
            schema=row[0],
            name=row[1],
            kind=_RELKIND_TO_NAME.get(row[2], row[2]),
        )
        for row in rows
    ]


@router.get(
    "/connections/{connection_id}/tables/{schema}/{table}",
    response_model=TableDetails,
)
def table_details(connection_id: str, schema: str, table: str) -> TableDetails:
    mc = _get(connection_id)
    with mc.conn.cursor() as cur:
        cur.execute(
            """
            SELECT c.relkind, c.reltuples::bigint
            FROM pg_class c
            JOIN pg_namespace n ON n.oid = c.relnamespace
            WHERE n.nspname = %s AND c.relname = %s
            """,
            (schema, table),
        )
        row = cur.fetchone()
        if row is None:
            raise HTTPException(status_code=404, detail="Relation not found")
        kind = _RELKIND_TO_NAME.get(row[0], row[0])
        est_rows = int(row[1]) if row[1] is not None else None

        cur.execute(
            """
            SELECT a.attname,
                   pg_catalog.format_type(a.atttypid, a.atttypmod) AS data_type,
                   NOT a.attnotnull AS is_nullable,
                   pg_get_expr(ad.adbin, ad.adrelid) AS default_expr,
                   a.attnum,
                   COALESCE(bool_or(i.indisprimary), false) AS is_primary
            FROM pg_attribute a
            JOIN pg_class c ON c.oid = a.attrelid
            JOIN pg_namespace n ON n.oid = c.relnamespace
            LEFT JOIN pg_attrdef ad ON ad.adrelid = a.attrelid AND ad.adnum = a.attnum
            LEFT JOIN pg_index i ON i.indrelid = a.attrelid AND a.attnum = ANY (i.indkey)
            WHERE n.nspname = %s AND c.relname = %s
              AND a.attnum > 0 AND NOT a.attisdropped
            GROUP BY a.attname, a.atttypid, a.atttypmod, a.attnotnull,
                     ad.adbin, ad.adrelid, a.attnum
            ORDER BY a.attnum
            """,
            (schema, table),
        )
        columns = [
            ColumnItem(
                name=r[0],
                data_type=r[1],
                is_nullable=bool(r[2]),
                default=r[3],
                position=int(r[4]),
                is_primary_key=bool(r[5]),
            )
            for r in cur.fetchall()
        ]

        cur.execute(
            """
            SELECT i.relname, pg_get_indexdef(x.indexrelid), x.indisunique, x.indisprimary
            FROM pg_index x
            JOIN pg_class i ON i.oid = x.indexrelid
            JOIN pg_class c ON c.oid = x.indrelid
            JOIN pg_namespace n ON n.oid = c.relnamespace
            WHERE n.nspname = %s AND c.relname = %s
            ORDER BY i.relname
            """,
            (schema, table),
        )
        indexes = [
            IndexItem(
                name=r[0],
                definition=r[1],
                is_unique=bool(r[2]),
                is_primary=bool(r[3]),
            )
            for r in cur.fetchall()
        ]

    return TableDetails(
        schema=schema,
        name=table,
        kind=kind,
        estimated_rows=est_rows,
        columns=columns,
        indexes=indexes,
    )


@router.get(
    "/connections/{connection_id}/tables/{schema}/{table}/rows",
    response_model=TableRowsResponse,
)
def table_rows(
    connection_id: str,
    schema: str,
    table: str,
    limit: int = 100,
    offset: int = 0,
) -> TableRowsResponse:
    if limit < 1 or limit > 10_000:
        raise HTTPException(status_code=400, detail="limit must be between 1 and 10000")
    if offset < 0:
        raise HTTPException(status_code=400, detail="offset must be >= 0")

    mc = _get(connection_id)
    query = sql.SQL("SELECT * FROM {}.{} LIMIT {} OFFSET {}").format(
        sql.Identifier(schema),
        sql.Identifier(table),
        sql.Literal(limit),
        sql.Literal(offset),
    )
    total: int | None = None
    with mc.conn.cursor() as cur:
        try:
            cur.execute(query)
        except psycopg.Error as exc:
            raise HTTPException(status_code=400, detail=str(exc).strip()) from exc
        rows = cur.fetchall()
        columns, jsonable = _rows_as_lists(cur.description, rows)
        # Best-effort total count (skipped for very large tables).
        try:
            count_query = sql.SQL("SELECT COUNT(*) FROM {}.{}").format(
                sql.Identifier(schema),
                sql.Identifier(table),
            )
            cur.execute(count_query)
            total_row = cur.fetchone()
            if total_row is not None:
                total = int(total_row[0])
        except psycopg.Error:
            total = None

    return TableRowsResponse(
        columns=columns,
        rows=jsonable,
        row_count=len(jsonable),
        total=total,
    )


# ---------------------------------------------------------------------------
# SQL execution
# ---------------------------------------------------------------------------


@router.post("/connections/{connection_id}/query", response_model=list[QueryResult])
def run_query(connection_id: str, req: QueryRequest) -> list[QueryResult]:
    statement = req.sql.strip()
    if not statement:
        raise HTTPException(status_code=400, detail="sql is empty")

    mc = _get(connection_id)
    results: list[QueryResult] = []
    notices: list[str] = []

    def on_notice(diag: psycopg.errors.Diagnostic) -> None:  # type: ignore[name-defined]
        if diag.message_primary:
            notices.append(diag.message_primary)

    mc.conn.add_notice_handler(on_notice)
    try:
        with mc.conn.cursor() as cur:
            start = time.perf_counter()
            try:
                cur.execute(statement)
            except psycopg.Error as exc:
                raise HTTPException(status_code=400, detail=str(exc).strip()) from exc

            while True:
                elapsed_ms = (time.perf_counter() - start) * 1000.0
                description = cur.description
                if description is not None:
                    try:
                        rows = cur.fetchmany(req.max_rows)
                    except psycopg.Error as exc:
                        raise HTTPException(status_code=400, detail=str(exc).strip()) from exc
                    columns, jsonable = _rows_as_lists(description, rows)
                    truncated = False
                    try:
                        # fetchone() to see if there's more data beyond max_rows.
                        extra = cur.fetchone()
                        if extra is not None:
                            truncated = True
                    except psycopg.Error:
                        pass
                    results.append(
                        QueryResult(
                            columns=columns,
                            rows=jsonable,
                            row_count=len(jsonable),
                            statement=statement,
                            elapsed_ms=round(elapsed_ms, 3),
                            notices=list(notices),
                            truncated=truncated,
                            command=cur.statusmessage,
                        )
                    )
                else:
                    results.append(
                        QueryResult(
                            columns=[],
                            rows=[],
                            row_count=cur.rowcount if cur.rowcount != -1 else 0,
                            statement=statement,
                            elapsed_ms=round(elapsed_ms, 3),
                            notices=list(notices),
                            truncated=False,
                            command=cur.statusmessage,
                        )
                    )
                notices.clear()
                if not cur.nextset():
                    break
                start = time.perf_counter()
    finally:
        try:
            mc.conn.remove_notice_handler(on_notice)
        except ValueError:
            pass

    return results
