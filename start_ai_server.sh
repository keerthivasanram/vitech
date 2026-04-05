#!/bin/bash
# ============================================================
# Python AI Embedding Service — LINUX SERVER Startup
# Workers: auto-detect CPU cores × 2 (max 16, min 4)
# Usage: bash start_ai_server.sh
#        WORKERS=8 bash start_ai_server.sh   (manual override)
# ============================================================

echo "[AI SERVICE] Starting Python Embedding Service (Linux Server Mode)..."

# Navigate to backend
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$SCRIPT_DIR/doc-embedding-system/backend"

# Auto-detect cores if WORKERS not set
# Local Qdrant Storage requires exactly 1 worker to prevent DB locking
WORKERS=1

HOST="${HOST:-0.0.0.0}"
PORT="${PORT:-8000}"

echo "[AI SERVICE] CPU Cores: $(nproc)"
echo "[AI SERVICE] Launching $WORKERS workers on $HOST:$PORT"

# Activate venv
if [ -f "../../.venv/bin/activate" ]; then
    source "../../.venv/bin/activate"
elif [ -f "../../../.venv/bin/activate" ]; then
    source "../../../.venv/bin/activate"
fi

exec python -m uvicorn main:app \
    --host "$HOST" \
    --port "$PORT" \
    --workers "$WORKERS" \
    --log-level info \
    --timeout-keep-alive 120
