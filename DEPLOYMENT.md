# Deployment Guide

## Prerequisites

- Node.js 18+
- MongoDB 6+
- Python 3.10+ (for embedding service)
- PM2 (`npm install -g pm2`) — for production process management
- Docker + Docker Compose (optional, recommended)

---

## Option A — Docker (recommended)

```bash
# 1. Copy and fill in secrets
cp backend/.env.example backend/.env
# Edit backend/.env — set JWT_SECRET, ADMIN_PASSWORD, etc.

# 2. Build and start all services
docker compose up -d --build

# Services started:
#   backend  → http://localhost:5000
#   embedding → http://localhost:8000
#   mongodb  → mongodb://localhost:27017
```

---

## Option B — Manual (PM2)

### 1. Configure environment

```bash
cp backend/.env.example backend/.env
# Edit backend/.env — mandatory fields:
#   JWT_SECRET      — minimum 32 random characters
#   ADMIN_PASSWORD  — strong password, not "adminpass"
#   MONGODB_URI     — mongodb://host:27017/technical_search_db
#   NODE_ENV        — production
```

### 2. Build the frontend

```bash
cd frontend
# Set your API URL if backend is on a different host
# Edit frontend/.env.production → VITE_API_URL=https://yourdomain.com
npm install
npm run build
cd ..
```

### 3. Install backend dependencies

```bash
cd backend
npm install --omit=dev
cd ..
```

### 4. Start the embedding service (Python)

```bash
cd doc-embedding-system/backend
pip install -r requirements.txt
uvicorn main:app --host 0.0.0.0 --port 8000
```

Or run in background:
```bash
nohup uvicorn main:app --host 0.0.0.0 --port 8000 &
```

### 5. Start backend with PM2

```bash
# Start in production mode
pm2 start ecosystem.config.js --env production

# Save process list so it survives reboots
pm2 save
pm2 startup   # follow the printed command to enable OS boot

# Useful PM2 commands
pm2 logs searchengine-backend
pm2 restart searchengine-backend
pm2 status
```

---

## Environment variables reference

| Variable | Required | Description |
|---|---|---|
| `JWT_SECRET` | Yes | Min 32 chars random string |
| `ADMIN_PASSWORD` | Yes | Admin login password |
| `MONGODB_URI` | Yes | MongoDB connection string |
| `NODE_ENV` | Yes | `production` or `development` |
| `PORT` | No | Backend port (default 5000) |
| `EMBEDDING_API_URL` | No | Python embedding service URL (default `http://localhost:8000/embed`) |
| `OLLAMA_URL` | No | Ollama LLM URL (default `http://localhost:11434`) |
| `ALLOWED_ORIGINS` | No | Comma-separated allowed CORS origins |

---

## Health check

```bash
curl http://localhost:5000/api/health
# {"status":"ok","db":"connected","uptime":...}
```

---

## Logs

PM2 logs are written to `./logs/backend-out.log` and `./logs/backend-error.log`.  
Activity logs in MongoDB auto-expire after **90 days** (TTL index on `activity_logs.created_at`).
