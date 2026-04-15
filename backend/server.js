const express = require('express');
const cors = require('cors');
const path = require('path');
const db = require('./db');
const { initVynexMongo } = require('./db/vynexMongo');
const { startWorker } = require('./workers/processWorker');
// Use override:false so Docker-injected env vars take precedence over .env file
// This ensures MONGODB_URI=mongodb://mongodb:27017/... from docker-compose works correctly
require('dotenv').config({ override: false });

const app = express();
const PORT = process.env.PORT || 5000;

// Orchestration logic to run AI Services
const { spawn } = require('child_process');
function startAIServices() {
    console.log('[ORCHESTRATOR] Booting Background AI Services automatically...');
    
    // 1. Start Python FastAPI Server via existing batch file
    try {
        const pythonBatPath = path.join(__dirname, '..', 'start_ai_server.bat');
        const pythonProcess = spawn('cmd.exe', ['/c', pythonBatPath], {
            cwd: path.join(__dirname, '..'),
            detached: true,
            stdio: 'ignore'
        });
        pythonProcess.unref();
        console.log('[ORCHESTRATOR] Python Embedding service signaled to start on Port 8000.');
    } catch (e) {
        console.warn('[ORCHESTRATOR_WARN] Could not spawn Python service:', e.message);
    }

    // 2. Start Local Llama via Ollama
    try {
        const ollamaProcess = spawn('ollama', ['serve'], {
            detached: true,
            stdio: 'ignore'
        });
        ollamaProcess.on('error', () => {
            // Ollama might already be a system service, ignore silently
        });
        ollamaProcess.unref();
        console.log('[ORCHESTRATOR] Ollama native engine signaled to start on Port 11434.');
    } catch (e) {
        console.warn('[ORCHESTRATOR_WARN] Could not spawn Ollama service:', e.message);
    }
}

// Boot internal ecosystem
startAIServices();

// Initialize Database & Workers
db.initDb().then(() => {
    startWorker(); // Start the bulk processing engine
}).catch(err => {
    console.error('[CRITICAL_STARTUP_ERROR]', err);
});
initVynexMongo(); // Initialize Vynex MongoDB connection

// Middleware
app.use(cors({
    origin: '*',
    allowedHeaders: ['Content-Type', 'Authorization', 'ngrok-skip-browser-warning']
}));
app.use(express.json({ limit: '100mb' }));
app.use(express.urlencoded({ limit: '100mb', extended: true }));
// Expose uploads directory statically as requested
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));
// Routes
const uploadRouter  = require('./routes/upload');
const searchRouter  = require('./routes/search');
const adminRouter   = require('./routes/admin');
const settingsRouter = require('./routes/settings');
const chatRouter    = require('./routes/chat');
const clientsRouter = require('./routes/clients');

app.use('/api/upload',          uploadRouter);
app.use('/api/semantic-search', searchRouter);
app.use('/api/admin',           adminRouter);
app.use('/api/settings',        settingsRouter);
app.use('/api/chat',            chatRouter);
app.use('/api/clients',         clientsRouter);

// Standard Metadata Search (SQL ILIKE)
app.get('/api/documents', async (req, res) => {
    const { query } = req.query;
    try {
        const database = db.getDb();
        const docFilter = {};
        const assetFilter = {};
        if (query) {
            docFilter.$or = [
                { name: { $regex: query, $options: 'i' } },
                { client: { $regex: query, $options: 'i' } },
                { project: { $regex: query, $options: 'i' } },
                { qn: { $regex: query, $options: 'i' } },
                { extracted_text: { $regex: query, $options: 'i' } },
                { tags: { $in: [new RegExp(query, 'i')] } }
            ];
            assetFilter.$or = [
                { fileName: { $regex: query, $options: 'i' } },
                { "metadata.client": { $regex: query, $options: 'i' } },
                { "metadata.project": { $regex: query, $options: 'i' } },
                { "metadata.description": { $regex: query, $options: 'i' } },
                { type: { $regex: query, $options: 'i' } }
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
app.get('/api/preview/:id', async (req, res) => {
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
            } catch (e) {}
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
app.get('/api/asset/:id', async (req, res) => {
    const { id } = req.params;
    try {
        const database = db.getDb();
        const { ObjectId } = require('mongodb');
        let doc = await database.collection('assets').findOne({ originalId: id });
        if (!doc) {
            try {
                const oid = (typeof id === 'string' && id.length === 24) ? new ObjectId(id) : null;
                if (oid) doc = await database.collection('assets').findOne({ _id: oid });
            } catch (e) {}
        }
        if (!doc && !isNaN(id)) {
             doc = await database.collection('assets').findOne({ _id: Number(id) });
        }
        if (!doc) {
             doc = await database.collection('assets').findOne({ _id: id });
        }

        if (!doc) {
            return res.status(404).json({ error: "Asset not found in registry" });
        }

        res.json({ 
            fileId: doc.originalId || doc._id.toString(),
            fileName: doc.fileName,
            fileUrl: `/api/upload/preview?path=${encodeURIComponent(doc.filePath || doc.fileName)}`,
            type: doc.type || "CAD",
            metadata: doc.metadata || {}
        });
    } catch (err) {
        console.error('[ASSET_API_ERROR]:', err);
        res.status(500).json({ error: 'Asset fetch failed' });
    }
});

// Admin Login
app.post('/api/login', (req, res) => {
    const { password } = req.body;
    if (password === (process.env.ADMIN_PASSWORD || 'adminpass')) {
        res.json({ success: true, token: 'authenticated-session-v1' });
    } else {
        res.status(401).json({ success: false, message: 'Invalid Authority Credentials' });
    }
});

// Health Check
app.get('/api/health', (req, res) => {
    res.json({ 
        status: 'INTELLIGENT_SEARCH_SYSTEM_LIVE', 
        core: 'v2.0.0-semantic',
        database: 'PostgreSQL Active'
    });
});

// Database Test Endpoint
app.get('/api/db-test', async (req, res) => {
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
app.get('/api/chunks', async (req, res) => {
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

app.listen(PORT, () => {
    console.log(`[VITECH_SERVER_UP] Semantic search core active on port ${PORT}`);
    console.log(`[NETWORK_INFO] Accessible via: http://localhost:${PORT} or Ngrok Tunnel`);
});

// Final error handler to intercept HTML 500 pages and output JSON
app.use((err, req, res, next) => {
    console.error('--- SERVER CRITICAL ERROR ---');
    console.error('Stack:', err.stack);
    console.error('-----------------------------');
    res.status(500).json({
        error: 'Internal Server Error',
        message: err.message,
        stack: err.stack
    });
});
