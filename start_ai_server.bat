@echo off
:: ============================================================
:: Python AI Embedding Service — SERVER / PRODUCTION Startup
:: Workers: auto-detect CPU cores (max 16)
:: Change WORKERS below to override manually, e.g. set WORKERS=8
:: ============================================================
echo [AI SERVICE] Starting Python Embedding Service (SERVER MODE)...
cd /d "%~dp0doc-embedding-system\backend"

:: Local Qdrant mode requires exactly 1 worker
set WORKERS=1

set HOST=0.0.0.0
set PORT=8000

echo [AI SERVICE] CPU Cores Detected: %CPU_CORES%
echo [AI SERVICE] Launching with %WORKERS% workers on %HOST%:%PORT%

call ..\..\..\.venv\Scripts\activate.bat 2>nul || call ..\..\.venv\Scripts\activate.bat 2>nul

python -m uvicorn main:app ^
    --host %HOST% ^
    --port %PORT% ^
    --log-level info ^
    --timeout-keep-alive 120

pause
