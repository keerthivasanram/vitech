const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { getDb } = require('../db');
const { logActivity } = require('../utils/logger');
const { enqueueDocument } = require('../services/queueService');
const { previewFolder, scanFolder } = require('../services/folderScanner');
const { processWorker } = require('../workers/processWorker');

// Ensure uploads directory exists
const UPLOADS_DIR = path.join(__dirname, '../uploads');
if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, UPLOADS_DIR),
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, uniqueSuffix + '-' + file.originalname);
    }
});

const upload = multer({
    storage,
    limits: { fileSize: 100 * 1024 * 1024 }
});

router.get('/test', (req, res) => res.json({ status: 'WORKING' }));

/**
 * Standard Upload
 */
router.post('/', upload.single('file'), async (req, res) => {
    if (!req.file) return res.status(400).json({ error: 'No file uploaded' });

    try {
        const { clientName, projectName, qn, tags, description } = req.body;
        const filePath = req.file.path;
        const fileName = req.file.originalname;

        const originalId = Date.now().toString() + '-' + Math.random().toString(36).substr(2, 5);

        // Background Process: Move to queue for persistent visibility and non-blocking response
        console.log(`[QUEUE_UPLOAD] Enqueueing ${fileName} for background processing...`);
        const jobId = await enqueueDocument(filePath, {
            fileName,
            client: clientName || 'Unknown',
            project: projectName || 'Internal',
            qn: qn || 'N/A',
            tags: tags ? tags.split(',').map(t => t.trim()) : [],
            description: description || '',
            originalId
        });

        // Start worker if not already running
        processWorker();

        logActivity('Upload', `Enqueued file for background indexing: ${fileName}`, 'success');
        res.json({ success: true, originalId, status: 'queued', jobId });
    } catch (err) {
        console.error('[UPLOAD_ERROR]:', err);
        res.status(500).json({ error: 'Background ingestion queuing failed', details: err.message });
    }
});

/**
 * Process Existing
 */
router.post('/process-existing', async (req, res) => {
    const { filePath, clientName, projectName, quotationNumber, tags, description } = req.body;
    const normalizedPath = filePath.replace(/\\/g, '/');

    if (!fs.existsSync(normalizedPath)) {
        return res.status(404).json({ error: 'File not found', triedPath: normalizedPath });
    }

    try {
        const stats = fs.statSync(normalizedPath);

        if (stats.isDirectory()) {
            const result = await scanFolder(normalizedPath, { client: clientName, project: projectName, qn: quotationNumber, tags });
            processWorker();
            return res.json({ success: true, mode: 'bulk', count: result.addedFiles });
        }

        const fileName = path.basename(normalizedPath);
        const originalId = Date.now().toString() + '-' + Math.random().toString(36).substr(2, 5);

        const jobId = await enqueueDocument(normalizedPath, {
            fileName,
            client: clientName || 'Unknown',
            project: projectName || 'Internal',
            qn: quotationNumber || 'N/A',
            tags: tags ? (Array.isArray(tags) ? tags : tags.split(',').map(t => t.trim())) : [],
            description: description || '',
            originalId
        });

        res.json({ success: true, originalId, status: 'queued', jobId });
    } catch (err) {
        console.error('[DIRECT_INDEX_ERROR]:', err);
        res.status(500).json({ error: 'Direct indexing failed', details: err.message });
    }
});

router.post('/bulk-stats', async (req, res) => {
    try {
        if (!req.body.filePath) return res.json({ success: false, totalFiles: 0, counts: {} });
        const stats = await previewFolder(req.body.filePath);
        res.json({ success: true, ...stats });
    } catch (e) {
        res.json({ success: false, totalFiles: 0, counts: {}, error: e.message });
    }
});

router.get('/bulk-queue-status', async (req, res) => {
    try {
        const db = getDb();
        const { client, project } = req.query;
        const filter = {};
        if (client) filter.client = client;
        if (project) filter.project = project;

        const stats = await db.collection('processing_queue').aggregate([
            { $match: filter },
            { $group: { _id: "$status", count: { $sum: 1 } } }
        ]).toArray();

        const counts = { pending: 0, processing: 0, completed: 0, failed: 0, total: 0 };
        stats.forEach(r => { counts[r._id] = r.count; counts.total += r.count; });

        res.json({ success: true, counts });
    } catch (e) { res.status(500).json({ error: e.message }); }
});

// Alias for global store synchronization
router.get('/status', async (req, res) => {
    try {
        const { fileIngestionQueue } = require('../services/queueService');
        const jobs = await fileIngestionQueue.getJobs(['active', 'waiting', 'failed', 'completed'], 0, 50);
        res.json({ success: true, processes: jobs });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

router.get('/preview', (req, res) => {
    const { path: filePath } = req.query;
    if (!filePath) return res.status(400).json({ error: 'Path is required' });

    const normalizedPath = filePath.replace(/\\/g, '/');
    if (fs.existsSync(normalizedPath)) {
        res.sendFile(path.resolve(normalizedPath));
    } else {
        res.status(404).json({ error: 'File not found on system' });
    }
});

module.exports = router;
