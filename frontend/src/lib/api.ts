const DEFAULT_BASE_URL = "http://localhost:8000";

export const API_BASE_URL: string =
  (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, "") ??
  DEFAULT_BASE_URL;

export interface ConnectionInfoPayload {
  host: string;
  port: number;
  database: string;
  user: string;
  password: string;
  ssl?: boolean;
}

export interface ConnectionCreated {
  id: string;
  host: string;
  port: number;
  database: string;
  user: string;
  server_version: string;
}

export interface SchemaItem {
  name: string;
}

export interface TableItem {
  schema: string;
  name: string;
  kind: string;
}

export interface ColumnItem {
  name: string;
  data_type: string;
  is_nullable: boolean;
  default: string | null;
  position: number;
  is_primary_key: boolean;
}

export interface IndexItem {
  name: string;
  definition: string;
  is_unique: boolean;
  is_primary: boolean;
}

export interface TableDetails {
  schema: string;
  name: string;
  kind: string;
  estimated_rows: number | null;
  columns: ColumnItem[];
  indexes: IndexItem[];
}

export interface QueryResult {
  columns: string[];
  rows: unknown[][];
  row_count: number;
  statement: string;
  elapsed_ms: number;
  notices: string[];
  truncated: boolean;
  command: string | null;
}

export interface TableRows {
  columns: string[];
  rows: unknown[][];
  row_count: number;
  total: number | null;
}

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
    ...init,
  });
  if (!res.ok) {
    let detail = res.statusText;
    try {
      const body = (await res.json()) as { detail?: string };
      if (body?.detail) detail = body.detail;
    } catch {
      // ignore json parse errors
    }
    throw new ApiError(detail, res.status);
  }
  if (res.status === 204) {
    return undefined as T;
  }
  return (await res.json()) as T;
}

export const api = {
  connect: (payload: ConnectionInfoPayload) =>
    request<ConnectionCreated>("/api/connections", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  disconnect: (id: string) =>
    request<{ closed: boolean }>(`/api/connections/${id}`, {
      method: "DELETE",
    }),

  listSchemas: (id: string) =>
    request<SchemaItem[]>(`/api/connections/${id}/schemas`),

  listTables: (id: string, schema: string) =>
    request<TableItem[]>(
      `/api/connections/${id}/tables?schema=${encodeURIComponent(schema)}`,
    ),

  tableDetails: (id: string, schema: string, table: string) =>
    request<TableDetails>(
      `/api/connections/${id}/tables/${encodeURIComponent(schema)}/${encodeURIComponent(table)}`,
    ),

  tableRows: (
    id: string,
    schema: string,
    table: string,
    limit = 100,
    offset = 0,
  ) =>
    request<TableRows>(
      `/api/connections/${id}/tables/${encodeURIComponent(schema)}/${encodeURIComponent(table)}/rows?limit=${limit}&offset=${offset}`,
    ),

  runQuery: (id: string, sql: string, maxRows = 1000) =>
    request<QueryResult[]>(`/api/connections/${id}/query`, {
      method: "POST",
      body: JSON.stringify({ sql, max_rows: maxRows }),
    }),
};
