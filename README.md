# falcondb-studio

A lightweight, web-based PostgreSQL admin — think of it as a slim pgAdmin you
can run anywhere. It ships a FastAPI backend that opens live connections to a
Postgres server and a React/Vite frontend that provides an object browser, a
SQL editor with syntax highlighting, and a paginated data viewer.

## Features

- Connect to any reachable PostgreSQL 12+ server (TLS optional)
- Browse schemas, tables, views, materialized views and foreign tables
- Inspect table columns (types, nullability, primary keys, defaults) and indexes
- Paginated table data viewer with row counts
- SQL editor with PostgreSQL syntax highlighting, `Ctrl/Cmd+Enter` to run
- Multi-statement result tabs, execution time and `NOTICE` capture

## Project layout

```
backend/   FastAPI service (Python 3.11, psycopg 3)
frontend/  Vite + React + TypeScript + Tailwind UI
docker-compose.yml  Optional Postgres + adminer for local development
```

## Running locally

### 1. Start a Postgres server

Any Postgres instance works. For local experimentation:

```bash
docker compose up -d postgres
# postgresql://postgres:postgres@localhost:5432/postgres
```

### 2. Start the backend

```bash
cd backend
poetry install
poetry run uvicorn app.main:app --reload --port 8000
```

The API is documented at http://localhost:8000/docs.

### 3. Start the frontend

```bash
cd frontend
npm install
cp .env.example .env   # adjust VITE_API_BASE_URL if the backend is not on :8000
npm run dev
```

Open http://localhost:5173 and connect to your database.

## API overview

All endpoints are namespaced under `/api` and operate on connection ids
returned by `POST /api/connections`.

| Method | Path | Description |
| ------ | ---- | ----------- |
| `POST`   | `/api/connections` | Open a new connection |
| `DELETE` | `/api/connections/{id}` | Close a connection |
| `GET`    | `/api/connections/{id}/databases` | List databases on the cluster |
| `GET`    | `/api/connections/{id}/schemas` | List schemas in the current database |
| `GET`    | `/api/connections/{id}/tables?schema=` | List tables/views in a schema |
| `GET`    | `/api/connections/{id}/tables/{schema}/{table}` | Column + index metadata |
| `GET`    | `/api/connections/{id}/tables/{schema}/{table}/rows?limit=&offset=` | Paginated rows |
| `POST`   | `/api/connections/{id}/query` | Execute arbitrary SQL |

## Security notes

- Credentials are held in the backend process memory only and never persisted.
- The backend trusts whatever SQL the client sends — deploy it only where the
  caller is already authenticated (e.g. behind an SSO proxy or on your
  workstation). It is not a multi-tenant service by itself.
- CORS is wide-open by default to make local dev painless; tighten
  `allow_origins` in `backend/app/main.py` before deploying.
