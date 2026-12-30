# Vitech Industrial Document Search

**[Project report · Vitech · Industrial document search](PROJECT_REPORT.md)**

Find engineering documents by client, project, quotation number or search terms. The application combines a React search interface, a Node.js API, MongoDB and a background document processor. An Electron entry point packages the desktop experience.

## Follow a document through the system

1. [Upload routes](backend/routes/upload.js) accept documents and their project context.
2. [The processing worker](backend/workers/processWorker.js) handles queued work separately from the upload request. A successful upload can precede searchable content.
3. [Database initialization](backend/db/index.js) sets up MongoDB collections and indexes.
4. [Search routes](backend/routes/search.js) handle queries. [File routes](backend/routes/files.js) provide access to the underlying documents.

## Run the web application locally

Install Node.js and npm and start a development MongoDB instance. In a terminal at the repository root, run

```sh
cd backend
npm ci
cp .env.example .env
```

On Windows PowerShell, use `Copy-Item .env.example .env` for the last step. Edit the local file before starting the API.

| Setting | Local configuration |
| --- | --- |
| `MONGODB_URI` | Use a dedicated development database |
| `JWT_SECRET`, `ADMIN_PASSWORD` | Generate fresh local values |
| `DATA_STORAGE_PATH` | Choose a writable directory for test documents |
| `PORT`, `ALLOWED_ORIGINS` | Use port 5000 and allow the local frontend origin |

Run `npm start` in the backend directory. Check [API health](http://localhost:5000/api/health) for database connectivity. In a second terminal at the repository root, run

```sh
cd frontend
npm ci
npm run dev
```

Open the URL printed by Vite. Its [development proxy](frontend/vite.config.js) forwards API requests to port 5000.

## Verify the search flow

Upload a small sample PDF with a distinctive phrase and a fictional quotation number. Wait for processing, search for that phrase and check that the returned file matches the upload. If results are missing, check the worker logs and storage permissions first.

Semantic search and chat depend on the configured AI services. Review the embedding, router, Python search and Ollama settings in [the environment template](backend/.env.example) before testing those features. The API health check alone does not verify them.

## Further reading

- [Architecture and workflow](architecture_and_workflow.md) covers ingestion and retrieval.
- [Deployment guide](DEPLOYMENT.md) covers service configuration.
- [Desktop scripts](package.json) define Electron startup and platform builds.

Run `npm test` inside `backend/` with an isolated test database to execute the Jest suite.
