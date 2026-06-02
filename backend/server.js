const express = require('express');
const cors = require('cors');
const path = require('path');
const db = require('./db');
const { initVynexMongo } = require('./db/vynexMongo');
const { startWorker } = require('./workers/processWorker');
const { listUploadStatuses } = require('./services/uploadStatusService');
const { markDbReady } = require('./utils/logger');
const { runRetention } = require('./jobs/retentionJob');
const { rebuildSearchBlobs } = require('./services/blobRebuildService');
// Use override:false so Docker-injected env vars take precedence over .env file
// This ensures MONGODB_URI=mongodb://mongodb:27017/... from docker-compose works correctly
require('dotenv').config({ override: false });

// Fail fast if required env vars are missing
['JWT_SECRET', 'ADMIN_PASSWORD'].forEach(k => {
    if (!process.env[k]) { console.error(`FATAL: Missing required env var: ${k}`); process.exit(1); }
});
// Warn on weak secrets in production
if (process.env.NODE_ENV === 'production') {
    if ((process.env.JWT_SECRET || '').length < 32) console.warn('[SECURITY_WARN] JWT_SECRET is too short — use at least 32 random characters in production');
    if (['adminpass','admin','password','changeme','change-me'].includes(process.env.ADMIN_PASSWORD)) console.warn('[SECURITY_WARN] ADMIN_PASSWORD is using a default/weak value — change it before going live');
}

const { protect, adminOnly } = require('./middleware/authMiddleware');

const app = express();
const PORT = process.env.PORT || 5000;

// Orchestration logic to run AI Services
const { spawn } = require('child_process');
const os = require('os');
function startAIServices() {
    if (process.env.REMOTE_AI_SERVICES === 'true') {
        console.log('[ORCHESTRATOR] Remote AI services configured — skipping local spawn.');
        return;
    }

    console.log('[ORCHESTRATOR] Booting Background AI Services automatically...');
    const isWindows = os.platform() === 'win32';

    // 1. Start Python FastAPI Server
    try {
        let pythonCmd, pythonArgs, pythonOpts;
        const batPath = path.join(__dirname, '..', 'start_ai_server.bat');
        const shPath  = path.join(__dirname, '..', 'start_ai_server.sh');
        if (isWindows) {
            pythonCmd  = 'cmd.exe';
            pythonArgs = ['/c', batPath];
            pythonOpts = { cwd: path.join(__dirname, '..'), detached: true, stdio: 'ignore' };
        } else {
            pythonCmd  = '/bin/sh';
            pythonArgs = [shPath];
            pythonOpts = { cwd: path.join(__dirname, '..'), detached: true, stdio: 'ignore' };
        }
        const pythonProcess = spawn(pythonCmd, pythonArgs, pythonOpts);
        pythonProcess.on('error', e => console.warn('[ORCHESTRATOR_WARN] Python service spawn error:', e.message));
        pythonProcess.unref();
        console.log('[ORCHESTRATOR] Python Embedding service signaled to start on Port 8000.');
    } catch (e) {
        console.warn('[ORCHESTRATOR_WARN] Could not spawn Python service:', e.message);
    }

    // 2. Start Local Llama via Ollama
    try {
        const ollamaProcess = spawn('ollama', ['serve'], { detached: true, stdio: 'ignore' });
        ollamaProcess.on('error', e => {
            if (e.code !== 'ENOENT') console.warn('[ORCHESTRATOR_WARN] Ollama spawn error:', e.message);
            // ENOENT = ollama not installed — skip silently
        });
        ollamaProcess.unref();
        console.log('[ORCHESTRATOR] Ollama native engine signaled to start on Port 11434.');
    } catch (e) {
        console.warn('[ORCHESTRATOR_WARN] Could not spawn Ollama service:', e.message);
    }
}

// Boot internal ecosystem
startAIServices();

// Initialize Database & Workers — server only starts listening after DB is ready
db.initDb().then(() => {
    markDbReady(); // Logger can now persist to MongoDB
    startWorker(); // Start the bulk processing engine
    runRetention(db.getDb()).catch(err => console.error('[RETENTION_ERROR]', err.message));

    // Rebuild search blobs in background — non-blocking, runs after server is already listening
    setImmediate(async () => {
        try {
            console.log('[BLOB_REBUILD] Background search blob rebuild started...');
            await rebuildSearchBlobs(db.getDb());
            console.log('[BLOB_REBUILD] Complete.');
        } catch (err) {
            console.error('[BLOB_REBUILD_ERROR]', err.message);
        }
    });
    setInterval(() => runRetention(db.getDb()).catch(err => console.error('[RETENTION_ERROR]', err.message)), 24 * 60 * 60 * 1000);
    app.listen(PORT, () => {
        console.log(`[VITECH_SERVER_UP] Semantic search core active on port ${PORT}`);
        console.log(`[NETWORK_INFO] Accessible via: http://localhost:${PORT} or Ngrok Tunnel`);
    });
}).catch(err => {
    console.error('[CRITICAL_STARTUP_ERROR]', err);
    process.exit(1);
});
initVynexMongo(); // Initialize Vynex MongoDB connection

// Middleware
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');

const ALLOWED_ORIGINS = new Set(
    (process.env.ALLOWED_ORIGINS || 'http://localhost:5173,http://localhost:5000')
        .split(',').map(s => s.trim()).filter(Boolean)
);
app.use(cors({
    origin: (origin, callback) => {
        // No origin = same-origin request (or curl/mobile) — always allow
        if (!origin) return callback(null, true);
        // Explicitly listed origins
        if (ALLOWED_ORIGINS.has(origin)) return callback(null, true);
        // Any localhost / 127.0.0.1 (any port) — dev and preview
        if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return callback(null, true);
        // ngrok tunnels for client testing
        if (/\.ngrok(-free)?\.app$/.test(origin) || /\.ngrok\.io$/.test(origin)) return callback(null, true);
        // Block silently — don't throw, avoids flooding [SERVER_ERROR] log
        callback(null, false);
    },
    credentials: true,
    // Without an explicit methods array, the cors middleware defaults to
    // GET,HEAD,PUT,POST — which silently blocks DELETE / PATCH preflights
    // when the request comes through ngrok (cross-origin). That made admin
    // file/client/project deletion fail for remote users while working
    // fine on localhost (same-origin bypasses CORS entirely).
    methods: ['GET', 'HEAD', 'PUT', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'ngrok-skip-browser-warning']
}));
app.use(helmet({
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: false,
    crossOriginEmbedderPolicy: false,
    crossOriginOpenerPolicy: false,
    xFrameOptions: false
}));

// HTTPS enforcement in production (works behind reverse proxy / ngrok)
if (process.env.NODE_ENV === 'production') {
    app.use((req, res, next) => {
        const proto = req.headers['x-forwarded-proto'] || req.protocol;
        if (proto !== 'https') return res.redirect(301, `https://${req.headers.host}${req.url}`);
        res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
        next();
    });
}
app.use(require('cookie-parser')());

// Rate limiting
app.use('/api/auth/login',           rateLimit({ windowMs: 15 * 60 * 1000, max: 10,  message: { error: 'Too many login attempts, try again later' } }));
app.use('/api/auth/create-employee', rateLimit({ windowMs: 60 * 60 * 1000, max: 20,  message: { error: 'Too many account creations, try again later' } }));
app.use('/api/auth',                 rateLimit({ windowMs: 15 * 60 * 1000, max: 60,  message: { error: 'Too many requests, try again later' } }));
app.use('/api/admin',                rateLimit({ windowMs: 60 * 1000,      max: 120, message: { error: 'Admin rate limit exceeded' } }));
app.use('/api',                      rateLimit({ windowMs: 60 * 1000,      max: 2000 }));

app.use(express.json({ limit: '100mb' }));
app.use(express.urlencoded({ limit: '100mb', extended: true }));
// Expose uploads directory statically but protected
app.use('/uploads', protect, express.static(path.join(__dirname, 'uploads'), {
    setHeaders: (res, filePath, stat) => {
        const cadExts = ['.dwg', '.dxf', '.sldprt', '.sldasm', '.slddrw', '.prt', '.asm', '.ipt', '.iam', '.catpart', '.catproduct', '.3ds', '.sat', '.fbx', '.dae', '.step', '.stp', '.iges', '.igs', '.stl', '.obj'];
        if (cadExts.some(ext => filePath.toLowerCase().endsWith(ext))) {
            res.setHeader("Content-Type", "application/octet-stream");
        }
    }
}));
const uploadRouter = require('./routes/upload');
const searchRouter = require('./routes/search');
const adminRouter = require('./routes/admin');
const settingsRouter = require('./routes/settings');
const clientsRouter = require('./routes/clients');
const projectsRouter = require('./routes/projects');
const authRouter = require('./routes/auth');
const filesRouter = require('./routes/files');
const foldersRouter = require('./routes/folders');

app.use('/api/auth', authRouter);
app.use('/api/upload', protect, uploadRouter);
app.use('/api/files', protect, filesRouter);
app.use('/api/folders', protect, foldersRouter);
app.use('/api/semantic-search', protect, searchRouter);
app.use('/api/admin', protect, adminOnly, adminRouter);
app.use('/api/settings', protect, adminOnly, settingsRouter);
app.use('/api/clients', protect, clientsRouter);
app.use('/api/projects', protect, projectsRouter);

app.get('/api/upload-status', protect, async (req, res) => {
    try {
        const { client, project } = req.query;
        const files = await listUploadStatuses({ client, project }, { limit: 200 });
        res.json({ success: true, files });
    } catch (err) {
        console.error('[UPLOAD_STATUS_ERROR]:', err);
        res.status(500).json({ error: 'Upload status fetch failed' });
    }
});

app.delete('/api/upload-status', protect, async (req, res) => {
    try {
        const database = db.getDb();
        const { deletedCount } = await database.collection('files').deleteMany({
            status: { $in: ['completed', 'failed'] }
        });
        res.json({ success: true, cleared: deletedCount });
    } catch (err) {
        console.error('[UPLOAD_STATUS_CLEAR_ERROR]:', err);
        res.status(500).json({ error: 'Failed to clear upload history' });
    }
});

// Standard Metadata Search (SQL ILIKE)
app.get('/api/documents', protect, async (req, res) => {
    const { query } = req.query;
    try {
        const database = db.getDb();
        const docFilter = {};
        const assetFilter = {};
        if (query) {
            const safeQuery = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            docFilter.$or = [
                { name: { $regex: safeQuery, $options: 'i' } },
                { client: { $regex: safeQuery, $options: 'i' } },
                { project: { $regex: safeQuery, $options: 'i' } },
                { qn: { $regex: safeQuery, $options: 'i' } },
                { extracted_text: { $regex: safeQuery, $options: 'i' } },
                { tags: { $in: [new RegExp(safeQuery, 'i')] } }
            ];
            assetFilter.$or = [
                { fileName: { $regex: safeQuery, $options: 'i' } },
                { "metadata.client": { $regex: safeQuery, $options: 'i' } },
                { "metadata.project": { $regex: safeQuery, $options: 'i' } },
                { "metadata.description": { $regex: safeQuery, $options: 'i' } },
                { type: { $regex: safeQuery, $options: 'i' } }
            ];
        }

        const docsPromise = database.collection('documents')
            .find(docFilter)
            .sort({ date: -1, _id: -1 })
            .limit(100)
            .toArray();

        const assetsPromise = database.collection('assets')
            .find(assetFilter)
            .sort({ "metadata.uploadedAt": -1, _id: -1 })
            .limit(100)
            .toArray();

        const [docs, assets] = await Promise.all([docsPromise, assetsPromise]);

        const formattedDocs = docs.map(row => ({
            id: row.original_id || row._id.toString(),
            db_id: row._id,
            name: row.name,
            path: row.path,
            client: row.client,
            project: row.project,
            qn: row.qn,
            tags: row.tags,
            size: row.size,
            status: row.status,
            date: row.date ? new Date(row.date).toISOString().split('T')[0] : 'N/A',
            createdAt: row.date || new Date().toISOString(),
            extractedText: row.extracted_text
        }));

        const formattedAssets = assets.map(row => ({
            id: row.originalId || row._id.toString(),
            db_id: row._id,
            name: row.fileName,
            path: row.filePath || row.fileName,
            client: row.metadata?.client || 'Unknown',
            project: row.metadata?.project || 'General',
            qn: 'N/A',
            tags: [row.type],
            size: row.metadata?.size,
            status: 'Indexed',
            date: row.metadata?.uploadedAt ? new Date(row.metadata.uploadedAt).toISOString().split('T')[0] : 'N/A',
            createdAt: row.metadata?.uploadedAt || new Date().toISOString(),
            extractedText: row.metadata?.description || `Asset of type ${row.type}`
        }));

        const combined = [...formattedDocs, ...formattedAssets].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

        res.json(combined);
    } catch (err) {
        console.error('[DB_FETCH_ERROR]:', err);
        res.status(500).json({ error: 'Database fetch failed' });
    }
});

// Standalone Preview API (Text-Only)
app.get('/api/preview/:id', protect, async (req, res) => {
    const { id } = req.params;
    try {
        const database = db.getDb();
        // Try original_id first, then MongoDB _id
        const { ObjectId } = require('mongodb');
        let doc = await database.collection('documents').findOne({ original_id: id });
        if (!doc) {
            try {
                const oid = (typeof id === 'string' && id.length === 24) ? new ObjectId(id) : null;
                if (oid) doc = await database.collection('documents').findOne({ _id: oid });
            } catch (e) { }
        }
        if (!doc && !isNaN(id)) {
            doc = await database.collection('documents').findOne({ _id: Number(id) });
        }
        if (!doc) {
            doc = await database.collection('documents').findOne({ _id: id });
        }

        if (!doc) {
            return res.status(404).json({ error: "Document not found in registry" });
        }

        res.json({
            text: doc.extracted_text,
            path: doc.path,
            name: doc.name
        });
    } catch (err) {
        console.error('[PREVIEW_API_ERROR]:', err);
        res.status(500).json({ error: 'Preview fetch failed' });
    }
});

// Standalone Asset API (CAD/Images)
app.get('/api/asset/:id', protect, async (req, res) => {
    const { id } = req.params;
    try {
        const database = db.getDb();
        const { ObjectId } = require('mongodb');
        
        let doc = null;

        // 1. Try finding in 'assets' collection (primary for CAD/Images)
        doc = await database.collection('assets').findOne({ originalId: id });
        
        if (!doc) {
            try {
                const oid = (typeof id === 'string' && id.length === 24) ? new ObjectId(id) : null;
                if (oid) doc = await database.collection('assets').findOne({ _id: oid });
            } catch (e) { }
        }

        // 2. Fallback: Search in unified 'files' collection if not in assets
        if (!doc) {
            doc = await database.collection('files').findOne({ fileId: id });
        }
        if (!doc) {
            doc = await database.collection('files').findOne({ originalId: id });
        }

        // 3. Last resort ID variants
        if (!doc && !isNaN(id)) {
            doc = await database.collection('assets').findOne({ _id: Number(id) });
        }
        if (!doc) {
            doc = await database.collection('assets').findOne({ _id: id });
        }

        if (!doc) {
            return res.status(404).json({ error: "Asset not found in registry" });
        }

        // Use fileName or name depending on which collection we matched
        const fileName = doc.fileName || doc.name;
        const authHeader = req.headers.authorization?.split(' ')[1] || '';
        
        // Construct fileUrl using a relative path — the frontend handles the base URL
        const fileUrl = `/uploads/${encodeURIComponent(fileName)}?token=${authHeader}`;

        res.json({
            fileId: doc.originalId || doc.fileId || doc._id.toString(),
            fileName: fileName,
            fileUrl: fileUrl,
            localPath: doc.filePath || doc.path,
            type: doc.type || "CAD",
            metadata: doc.metadata || {
                client: doc.client || 'Internal',
                project: doc.project || 'General'
            }
        });
    } catch (err) {
        console.error('[ASSET_API_ERROR]:', err);
        res.status(500).json({ error: 'Asset fetch failed', message: err.message });
    }
});

// Health Check
app.get('/api/health', async (_req, res) => {
    try {
        await db.getDb().command({ ping: 1 });
        res.json({ status: 'ok', db: 'connected', uptime: Math.floor(process.uptime()), timestamp: new Date().toISOString() });
    } catch {
        res.status(503).json({ status: 'degraded', db: 'disconnected', uptime: Math.floor(process.uptime()), timestamp: new Date().toISOString() });
    }
});

// Database Test Endpoint
app.get('/api/db-test', protect, async (req, res) => {
    try {
        const database = db.getDb();
        await database.admin().ping();
        res.json({
            success: true,
            message: 'MongoDB connectivity verified.',
            data: { timestamp: new Date().toISOString() }
        });
    } catch (err) {
        console.error('[DB_TEST_ERROR]:', err);
        res.status(500).json({
            success: false,
            error: 'Database connection failed',
            message: err.message
        });
    }
});

// Debug: Get all chunks
app.get('/api/chunks', protect, async (req, res) => {
    try {
        const database = db.getDb();
        const docs = await database.collection('chunks').find({}).limit(100).toArray();
        res.json({
            success: true,
            count: docs.length,
            chunks: docs
        });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// Serve React frontend (production build)
app.use(express.static(path.join(__dirname, '../frontend/dist')));

// Catch-all: send all non-API GET requests to React's index.html
app.use((req, res, next) => {
    if (req.method === 'GET' && !req.path.startsWith('/api')) {
        res.sendFile(path.resolve(__dirname, '..', 'frontend', 'dist', 'index.html'));
    } else {
        next();
    }
});

// Final error handler — never expose stack traces in production
app.use((err, req, res, next) => {
    console.error('[SERVER_ERROR]', err.stack);
    res.status(err.status || 500).json({
        error: process.env.NODE_ENV === 'production' ? 'Internal server error' : err.message
    });
});
