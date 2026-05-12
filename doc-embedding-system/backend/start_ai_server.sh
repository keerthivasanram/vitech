#!/bin/sh
# Starts the Python embedding/extract-tables FastAPI service on port 8000.
# Auto-spawned by backend/server.js orchestrator on startup.

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$SCRIPT_DIR/doc-embedding-system/backend"
exec python -m uvicorn main:app --host 0.0.0.0 --port 8000
