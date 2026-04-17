# falcondb-studio backend

FastAPI service that proxies PostgreSQL connections for the falcondb-studio web UI.

## Quickstart

```bash
poetry install
poetry run uvicorn app.main:app --reload --port 8000
```

Interactive docs: http://localhost:8000/docs
