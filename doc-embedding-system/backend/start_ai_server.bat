@echo off
REM Starts the Python embedding/extract-tables FastAPI service on port 8000.
REM Auto-spawned by backend/server.js orchestrator on startup.

cd /d "%~dp0doc-embedding-system\backend"
python -m uvicorn main:app --host 0.0.0.0 --port 8000
