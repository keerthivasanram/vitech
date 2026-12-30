# Vitech Document Search

A search application for engineering documents. It finds files by meaning, keyword, quotation number or dimension, in a browser or a desktop app.

## The problem

Staff remember a client, a size or a phrase, but not which folder holds the document.

## Features

- Accepts single uploads and folder scans, and organises files by client and project.
- Extracts text from PDF, Word, Excel and scanned images.
- Searches by keyword, meaning, quotation number and dimension.
- Previews documents in the browser and answers questions through chat.
- Runs in a browser or as an Electron desktop app.

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 18, Vite, Tailwind CSS, Zustand, React Router |
| Desktop | Electron, electron-builder |
| Backend | Node.js, Express 5, JWT, bcrypt, Helmet, rate limiting |
| AI service | Python, FastAPI, sentence-transformers (all-MiniLM-L6-v2, 384 dimensions) |
| Data | MongoDB 7 (documents and text), Qdrant (vectors) |
| Extraction | pdf-parse, pdfplumber, Mammoth, SheetJS, Tesseract.js |
| Language model | Llama 3.2 1B through Ollama |
| Deployment | Docker Compose, PM2 |

## How it works

1. An upload is stored and queued, so the user does not wait for processing. Up to eight files are processed at once.
2. The worker extracts text, splits it into chunks and finds dimensions. The Python service creates the vectors.
3. A search runs keyword and vector retrieval. The ranking engine combines them using Reciprocal Rank Fusion, field weights, and dimension and metadata matches.

## Run locally

You need Node.js, Python and MongoDB.

**Backend**

```sh
cd backend
npm ci
cp .env.example .env              # PowerShell: Copy-Item .env.example .env
npm start
```

Fill in `.env` before starting. The API runs at `http://localhost:5000`, and `/api/health` shows whether the database is connected.

**Frontend**, in a second terminal

```sh
cd frontend
npm ci
npm run dev
```

**AI service**, needed for search by meaning. Qdrant runs inside this service, so it needs no separate installation.

```sh
cd doc-embedding-system
pip install -r requirements.txt
cd backend
uvicorn main:app --port 8000
```

Chat needs Ollama with the model named in `OLLAMA_MODEL`. The model definition is in [ai_training/Modelfile](ai_training/Modelfile).

## Settings

| Setting | Purpose |
|---|---|
| `MONGODB_URI` | MongoDB connection |
| `JWT_SECRET`, `ADMIN_PASSWORD` | Login security. Use fresh values |
| `DATA_STORAGE_PATH` | Folder for uploaded files |
| `EMBEDDING_API_URL`, `PYTHON_SEARCH_URL`, `PYTHON_API_KEY` | Connection to the Python AI service |
| `OLLAMA_URL`, `OLLAMA_MODEL` | Language model for chat |
| `ALLOWED_ORIGINS` | Frontend addresses allowed to call the API |

Never commit real keys or passwords.

## Folder structure

| Path | Contents |
|---|---|
| `backend/routes/` | API routes |
| `backend/services/search/` | Query building, scoring and ranking |
| `backend/workers/` | Background document processing |
| `backend/utils/` | Text extraction, chunking and dimension parsing |
| `doc-embedding-system/` | Python service for vectors and table extraction |
| `frontend/src/pages/` | Search, upload, preview and admin pages |
| `electron/` | Desktop app |

## Data model

Main collections: `documents`, `chunks`, `assets`, `processing_queue`, `system_settings`.

## Main API routes

| Route | Purpose |
|---|---|
| `/api/auth` | Login and accounts |
| `/api/upload` | Upload files and scan folders |
| `/api/semantic-search` | Search |
| `/api/files` | Open and preview files |
| `/api/folders` | Folder organisation |
| `/api/clients, /api/projects` | Clients and projects |
| `/api/admin, /api/settings` | Administrator functions |

All routes except login need a token. Admin and settings routes need the administrator role.

## Tests

```sh
cd backend
npm test
```

The Jest suite covers login, search, settings and uploads. Use a separate test database.

## Current limits

The job queue is held in memory, so recovery after a restart needs work. CAD files are found by their metadata, not by the drawing content.

## More information

- [PROJECT_REPORT.md](PROJECT_REPORT.md)
- [DEPLOYMENT.md](DEPLOYMENT.md)
