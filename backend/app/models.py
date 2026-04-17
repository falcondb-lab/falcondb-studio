"""Pydantic models for request/response schemas."""
from __future__ import annotations

from typing import Any

from pydantic import BaseModel, Field


class ConnectionInfo(BaseModel):
    """Parameters used to open a PostgreSQL connection."""

    host: str = Field(default="localhost")
    port: int = Field(default=5432, ge=1, le=65535)
    database: str = Field(default="postgres")
    user: str = Field(default="postgres")
    password: str = Field(default="")
    ssl: bool = Field(default=False, description="Require TLS for this connection.")


class ConnectionCreated(BaseModel):
    id: str
    host: str
    port: int
    database: str
    user: str
    server_version: str


class ConnectionSummary(BaseModel):
    id: str
    host: str
    port: int
    database: str
    user: str


class DatabaseItem(BaseModel):
    name: str
    is_current: bool = False


class SchemaItem(BaseModel):
    name: str


class TableItem(BaseModel):
    schema_name: str = Field(alias="schema")
    name: str
    kind: str  # 'table' | 'view' | 'materialized_view' | 'foreign_table' | 'partitioned_table'

    model_config = {"populate_by_name": True}


class ColumnItem(BaseModel):
    name: str
    data_type: str
    is_nullable: bool
    default: str | None = None
    position: int
    is_primary_key: bool = False


class IndexItem(BaseModel):
    name: str
    definition: str
    is_unique: bool
    is_primary: bool


class TableDetails(BaseModel):
    schema_name: str = Field(alias="schema")
    name: str
    kind: str
    estimated_rows: int | None = None
    columns: list[ColumnItem]
    indexes: list[IndexItem]

    model_config = {"populate_by_name": True}


class QueryRequest(BaseModel):
    sql: str
    max_rows: int = Field(default=1000, ge=1, le=100_000)


class QueryResult(BaseModel):
    columns: list[str]
    rows: list[list[Any]]
    row_count: int
    statement: str
    elapsed_ms: float
    notices: list[str] = Field(default_factory=list)
    truncated: bool = False
    command: str | None = None


class TableRowsResponse(BaseModel):
    columns: list[str]
    rows: list[list[Any]]
    row_count: int
    total: int | None = None
