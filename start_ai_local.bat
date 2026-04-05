@echo off
:: ============================================================
:: Python AI Embedding Service — LOCAL DEV Startup
:: Workers: 1 (required for local Qdrant file storage)
:: ============================================================
echo [AI SERVICE] Starting Python Embedding Service (LOCAL - 1 worker)...
cd /d "%~dp0doc-embedding-system\backend"

set WORKERS=1
set HOST=127.0.0.1
set PORT=8000

call ..\..\..\.venv\Scripts\activate.bat 2>nul || call ..\..\.venv\Scripts\activate.bat 2>nul

python -m uvicorn main:app ^
    --host %HOST% ^
    --port %PORT% ^
    --log-level info

pause
