const express = require('express');
const router = express.Router();
const rateLimit = require('express-rate-limit');
const { getDb } = require('../db');
const { fileIngestionQueue } = require('../services/queueService');
const { getUploadStatusSummary, listUploadStatuses } = require('../services/uploadStatusService');
const { getLogsFromDb } = require('../utils/logger');
require('dotenv').config();

const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;
if (!ADMIN_PASSWORD) throw new Error('FATAL: ADMIN_PASSWORD env var is required');

const destructiveLimit = rateLimit({
    windowMs: 60 * 60 * 1000,
    max: 5,
    message: { error: 'Too many destructive operations. Try again in an hour.' },
});

/**
 * POST /api/admin/reset-database
 * Wipes all MongoDB collections for a clean repo state.
 */
router.post('/reset-database', destructiveLimit, async (req, res) => {
    const { password } = req.body;
    if (password !== ADMIN_PASSWORD) return res.status(403).json({ error: 'Unauthorized' });

    try {
        const path = require('path');
        const fs = require('fs');
        const { getDb, client } = require('../db');
        const { getVynexDb } = require('../db/vynexMongo');
        const { clearQueueSystem } = require('../services/queueService');

        // 1. Clear in-memory queue
        clearQueueSystem();

        // 2. Clear MongoDB collections in main database
        const db = getDb();
        const mainCollections = [
            'documents', 'chunks', 'assets', 'files', 
            'processing_queue', 'search_logs', 'activity_logs'
        ];
        
        const mainWipe = Promise.all(mainCollections.map(col => 
            db.collection(col).deleteMany({}).catch(e => console.warn(`[WIPE_WARN] ${col}: ${e.message}`))
        ));

        // 3. Clear alternative databases if they exist (technical_search, vynex_db)
        let altWipe = Promise.resolve();
        try {
            const admin = client.db().admin();
            const dbs = await admin.listDatabases();
            const targetDbs = dbs.databases.filter(d => 
                ['technical_search', 'vynex_db'].includes(d.name)
            );

            altWipe = Promise.all(targetDbs.map(async (target) => {
                const altDb = client.db(target.name);
                const collections = await altDb.listCollections().toArray();
                return Promise.all(collections.map(c => altDb.collection(c.name).deleteMany({})));
            }));
        } catch (e) {
            console.warn('[ALT_WIPE_SKIPPED]', e.message);
        }

        // 4. Wipe physical uploads folder
        const UPLOADS_DIR = path.join(__dirname, '../uploads');
        if (fs.existsSync(UPLOADS_DIR)) {
            const files = fs.readdirSync(UPLOADS_DIR);
            for (const file of files) {
                if (file === '.gitkeep') continue;
                try {
                    fs.unlinkSync(path.join(UPLOADS_DIR, file));
                } catch (e) {
                    console.warn(`[FS_WIPE_WARN] Could not delete ${file}: ${e.message}`);
                }
            }
        }

        // 5. Purge Python Vector Service (Qdrant)
        const axios = require('axios');
        let pythonWipe = Promise.resolve();
        try {
            const PYTHON_ADDR = process.env.EMBEDDING_API_URL || 'http://localhost:8000';
            const PYTHON_BASE = PYTHON_ADDR.split('/embed')[0]; // Strip path if present
            const PYTHON_KEY = process.env.PYTHON_API_KEY || 'vitech-dev-secret';
            
            console.log(`[ADMIN] Requesting Python vector purge at ${PYTHON_BASE}/reset...`);
            pythonWipe = axios.post(`${PYTHON_BASE}/reset`, {}, {
                headers: { 'Authorization': `Bearer ${PYTHON_KEY}` },
                timeout: 5000
            }).catch(e => console.warn(`[PYTHON_WIPE_WARN] Vector purge failed: ${e.message}`));
        } catch (e) {
            console.warn('[PYTHON_WIPE_SKIPPED]', e.message);
        }

        await Promise.all([mainWipe, altWipe, pythonWipe]);

        console.log('[ADMIN] Full Nuclear Reset — All collections, vectors, queues, and folders purged');
        
        // Final log to the now-empty activity_logs
        const { logActivity } = require('../utils/logger');
        logActivity('Admin', 'Nuclear repository wipe executed — Total System Purge', 'warning');

        res.json({ success: true, message: 'Hard reset complete. Database, queues, and folders purged.' });
    } catch (err) {
        console.error('[ADMIN_RESET_ERROR]:', err);
        res.status(500).json({ error: 'Hard reset failed', details: err.message });
    }
});


/**
 * POST /api/admin/clear-vector-db
 * Specifically clears chunks/embeddings only.
 */
router.post('/clear-vector-db', destructiveLimit, async (req, res) => {
    const { password } = req.body;
    if (password !== ADMIN_PASSWORD) return res.status(403).json({ error: 'Unauthorized' });

    try {
        const db = getDb();
        await db.collection('chunks').deleteMany({});
        console.log('[ADMIN] Vector Clusters Purged');
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: 'Vector purge failed' });
    }
});

/**
 * POST /api/admin/delete-documents
 * Purges physical document records from MongoDB while keeping vectors/configs.
 */
router.post('/delete-documents', destructiveLimit, async (req, res) => {
    const { password } = req.body;
    if (password !== ADMIN_PASSWORD) return res.status(403).json({ error: 'Unauthorized' });

    try {
        const db = getDb();
        await db.collection('documents').deleteMany({});
        console.log('[ADMIN] Documents Collection Purged');
        res.json({ success: true, message: 'All documents purged.' });
    } catch (err) {
        console.error('[ADMIN_DELETE_DOCS_ERROR]:', err);
        res.status(500).json({ error: 'Document purge failed' });
    }
});

/**
 * GET /api/admin/processing-status
 * Fetch queue status from BullMQ (Redis).
 */
router.get('/processing-status', async (req, res) => {
  try {
    const db = getDb();
    const summary = await getUploadStatusSummary();
    const totalDocsFromDocs = await db.collection('documents').countDocuments();
    const totalDocsFromAssets = await db.collection('assets').countDocuments();
    const totalDocs = totalDocsFromDocs + totalDocsFromAssets;

    res.json({
      pending: summary.counts.pending || 0,
      processing: summary.counts.processing || 0,
      completed: summary.counts.completed || 0,
      failed: summary.counts.failed || 0,
      totalDocuments: totalDocs
    });
  } catch (err) {
    console.error('[ADMIN_STATUS_ERROR]:', err);
    res.status(500).json({ error: 'Status fetch failed' });
  }
});

/**
 * GET /api/admin/system-status
 * Aggregated metrics for the dashboard utilizing BullMQ totals.
 */
router.get('/system-status', async (req, res) => {
    try {
        const db = getDb();
        const summary = await getUploadStatusSummary();
        const totalDocsFromDocs = await db.collection('documents').countDocuments();
        const totalDocsFromAssets = await db.collection('assets').countDocuments();
        const totalDocs = totalDocsFromDocs + totalDocsFromAssets;
        
        const processedFromDocs = await db.collection('documents').countDocuments({ status: 'Indexed' });
        const processedFromAssets = await db.collection('assets').countDocuments(); // Assume assets are instantly indexed
        const processedDocs = processedFromDocs + processedFromAssets;
        
        const pendingDocs = (summary.counts.pending || 0) + (summary.counts.processing || 0);
        const failedDocs = summary.counts.failed || 0;
        const queryCount = await db.collection('search_logs').countDocuments();

        res.json({
            metrics: {
                totalDocs,
                processedDocs,
                pendingDocs,
                queryCount,
                failedDocs
            },
            health: {
                llm: 'Active',
                vectorDb: 'Synced'
            }
        });
    } catch (err) {
        console.error('[SYSTEM_STATUS_ERROR]:', err);
        res.status(500).json({ error: 'System status fetch failed' });
    }
});

/**
 * GET /api/admin/file-type-stats
 * Returns count of files grouped by extension across documents + assets.
 */
router.get('/file-type-stats', async (req, res) => {
    try {
        const db = getDb();
        const [docStats, assetStats] = await Promise.all([
            db.collection('documents').aggregate([
                { $project: { ext: { $toLower: { $arrayElemAt: [{ $split: ['$name', '.'] }, -1] } } } },
                { $group: { _id: '$ext', count: { $sum: 1 } } }
            ]).toArray(),
            db.collection('assets').aggregate([
                { $project: { ext: { $toLower: { $arrayElemAt: [{ $split: ['$fileName', '.'] }, -1] } } } },
                { $group: { _id: '$ext', count: { $sum: 1 } } }
            ]).toArray()
        ]);

        const merged = {};
        for (const s of [...docStats, ...assetStats]) {
            if (s._id) merged[s._id] = (merged[s._id] || 0) + s.count;
        }
        const result = Object.entries(merged)
            .map(([ext, count]) => ({ ext, count }))
            .sort((a, b) => b.count - a.count);

        res.json(result);
    } catch (err) {
        console.error('[FILE_TYPE_STATS_ERROR]:', err);
        res.status(500).json({ error: 'File type stats failed' });
    }
});

/**
 * GET /api/admin/logs
 * Fetch recent activity logs (uploads, queue events, searches).
 */
router.get('/logs', async (req, res) => {
    try {
        const db = getDb();
        const limit = Number(req.query.limit) || 100;

        // 1. Activity logs (upload + queue events from our logger)
        const activityLogs = await getLogsFromDb(limit);

        // 2. Search logs (from the existing search_logs collection)
        const searchLogs = await db.collection('search_logs')
            .find({})
            .sort({ timestamp: -1 })
            .limit(50)
            .toArray();

        const formattedSearchLogs = searchLogs.map(l => ({
            id:        l._id.toString(),
            timestamp: l.timestamp,
            action:    'Search',
            message:   `Query: "${l.query}"`,
            type:      'info'
        }));

        // Merge and sort by timestamp descending
        const merged = [
            ...activityLogs.map(l => ({ ...l, id: l._id?.toString() || l.id })),
            ...formattedSearchLogs
        ].sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
         .slice(0, limit);

        res.json(merged);
    } catch (err) {
        console.error('[ADMIN_LOGS_ERROR]:', err);
        res.status(500).json({ error: 'Log fetch failed' });
    }
});

/**
 * POST /api/admin/clear-errors
 * Clear the in-memory anomaly audit (failed jobs).
 */
router.post('/clear-errors', async (req, res) => {
    try {
        fileIngestionQueue.clearFailedJobs();
        res.json({ success: true, message: 'Anomaly audit cleared.' });
    } catch(err) {
        res.status(500).json({ error: 'Purge failed' });
    }
});

/**
 * GET /api/admin/pending-works
 * Fetch detailed dead-letter/active works from BullMQ.
 */
router.get('/pending-works', async (req, res) => {
    try {
        const works = await listUploadStatuses({}, { limit: 200 });
        const formattedWorks = works.map(work => ({
            id: work.jobId || work.id,
            file_name: work.name || work.fileName || 'Unknown File',
            status: work.queueState === 'pending' ? 'pending' : work.status,
            progress: work.progress ?? 0,
            phase: work.phase || '',
            error_message: work.error || null,
            client: work.client || null,
            project: work.project || null,
            batchId: work.batchId || null,
            created_at: work.createdAt,
            updated_at: work.updatedAt
        }));

        res.json(formattedWorks.sort((a, b) => (b.updated_at || 0) - (a.updated_at || 0)));
    } catch (err) {
        console.error('[PENDING_WORKS_ERROR]:', err);
        res.status(500).json({ error: 'Pending works fetch failed' });
    }
});

/**
 * POST /api/admin/process-folder
 * Scans a server-side directory for bulk document ingestion.
 */
router.post('/process-folder', async (req, res) => {
    const { folderPath } = req.body;
    if (!folderPath) return res.status(400).json({ error: 'Folder path is required' });

    try {
        const { scanFolder } = require('../services/folderScanner');
        const { startWorker } = require('../workers/processWorker');
        
        const result = await scanFolder(folderPath, { 
            client: 'Bulk-Import', 
            project: 'Server-Scan' 
        });
        
        // Ensure worker is active
        startWorker();

        const { logActivity } = require('../utils/logger');
        logActivity('Admin', `Bulk scan started for: ${folderPath}`, 'info');

        res.json({ 
            success: true, 
            message: `Scan initiated. Found ${result.addedFiles} new files.`,
            count: result.addedFiles 
        });
    } catch (err) {
        console.error('[PROCESS_FOLDER_ERROR]:', err);
        res.status(500).json({ error: 'Folder scan failed', details: err.message });
    }
});

/**
 * POST /api/admin/db-sync
 * Removes DB records for files that no longer exist on disk.
 */
router.post('/db-sync', async (req, res) => {
    const fs   = require('fs');
    const path = require('path');
    const db   = getDb();

    let removedDocs   = 0;
    let removedChunks = 0;
    let removedAssets = 0;
    let removedFiles  = 0;
    const ghostDocIds = [];

    try {
        // 1. Documents
        const docs = await db.collection('documents').find({}, { projection: { _id: 1, original_id: 1, path: 1 } }).toArray();
        for (const doc of docs) {
            if (doc.path && !fs.existsSync(doc.path)) {
                ghostDocIds.push(doc._id);
                await db.collection('documents').deleteOne({ _id: doc._id });
                removedDocs++;
            }
        }
        if (ghostDocIds.length > 0) {
            const { deletedCount } = await db.collection('chunks').deleteMany({
                document_id: { $in: ghostDocIds.map(id => id.toString()) }
            });
            removedChunks += deletedCount;
        }

        // 2. Assets
        const UPLOADS_DIR = path.join(__dirname, '../uploads');
        const assets = await db.collection('assets').find({}, { projection: { _id: 1, filePath: 1, fileName: 1 } }).toArray();
        for (const asset of assets) {
            const diskPath = asset.filePath || (asset.fileName ? path.join(UPLOADS_DIR, asset.fileName) : null);
            if (diskPath && !fs.existsSync(diskPath)) {
                await db.collection('assets').deleteOne({ _id: asset._id });
                removedAssets++;
            }
        }

        // 3. Files collection
        const files = await db.collection('files').find({}, { projection: { _id: 1, path: 1, filePath: 1 } }).toArray();
        for (const file of files) {
            const diskPath = file.path || file.filePath;
            if (diskPath && !fs.existsSync(diskPath)) {
                await db.collection('files').deleteOne({ _id: file._id });
                removedFiles++;
            }
        }

        const { logActivity } = require('../utils/logger');
        const total = removedDocs + removedAssets + removedFiles;
        logActivity('Admin', `DB Sync: removed ${total} ghost records (docs:${removedDocs}, chunks:${removedChunks}, assets:${removedAssets}, files:${removedFiles})`, 'info');

        res.json({ success: true, removed: { documents: removedDocs, chunks: removedChunks, assets: removedAssets, files: removedFiles }, total });
    } catch (err) {
        console.error('[DB_SYNC_ERROR]:', err);
        res.status(500).json({ error: 'DB sync failed', details: err.message });
    }
});

module.exports = router;

