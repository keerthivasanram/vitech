const express = require('express');
const router = express.Router();
const { getDb } = require('../db');
const { fileIngestionQueue } = require('../services/queueService');
require('dotenv').config();

const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'adminpass';

/**
 * POST /api/admin/reset-database
 * Wipes all MongoDB collections for a clean repo state.
 */
router.post('/reset-database', async (req, res) => {
    const { password } = req.body;
    if (password !== ADMIN_PASSWORD) return res.status(403).json({ error: 'Unauthorized' });

    try {
        const db = getDb();
        await db.collection('documents').deleteMany({});
        await db.collection('chunks').deleteMany({});
        await db.collection('processing_queue').deleteMany({});
        await db.collection('search_logs').deleteMany({});
        
        console.log('[ADMIN] Database Reset Successful');
        res.json({ success: true, message: 'All technical data clusters purged.' });
    } catch (err) {
        console.error('[ADMIN_RESET_ERROR]:', err);
        res.status(500).json({ error: 'Hard reset failed' });
    }
});

/**
 * POST /api/admin/clear-vector-db
 * Specifically clears chunks/embeddings only.
 */
router.post('/clear-vector-db', async (req, res) => {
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
router.post('/delete-documents', async (req, res) => {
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
    const metrics = await fileIngestionQueue.getJobCounts();
    const totalDocsFromDocs = await db.collection('documents').countDocuments();
    const totalDocsFromAssets = await db.collection('assets').countDocuments();
    const totalDocs = totalDocsFromDocs + totalDocsFromAssets;

    res.json({
      pending: metrics.waiting || 0,
      processing: metrics.active || 0,
      completed: metrics.completed || 0,
      failed: metrics.failed || 0,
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
        const metrics = await fileIngestionQueue.getJobCounts();
        const totalDocsFromDocs = await db.collection('documents').countDocuments();
        const totalDocsFromAssets = await db.collection('assets').countDocuments();
        const totalDocs = totalDocsFromDocs + totalDocsFromAssets;
        
        const processedFromDocs = await db.collection('documents').countDocuments({ status: 'Indexed' });
        const processedFromAssets = await db.collection('assets').countDocuments(); // Assume assets are instantly indexed
        const processedDocs = processedFromDocs + processedFromAssets;
        
        const pendingDocs = (metrics.waiting || 0) + (metrics.active || 0);
        const failedDocs = metrics.failed || 0;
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
 * GET /api/admin/logs
 * Fetch recent search and activity logs.
 */
router.get('/logs', async (req, res) => {
    try {
        const db = getDb();
        const logs = await db.collection('search_logs')
            .find({})
            .sort({ timestamp: -1 })
            .limit(50)
            .toArray();
        
        // Format for frontend (log.action, log.message, log.type)
        const formattedLogs = logs.map(l => ({
            id: l._id,
            timestamp: l.timestamp,
            action: 'Search Query',
            message: `Neural request: "${l.query}"`,
            type: 'info'
        }));

        res.json(formattedLogs);
    } catch (err) {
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
        // Fetch last 50 jobs across core states
        const activeJobs = await fileIngestionQueue.getJobs(['active', 'waiting', 'failed', 'completed'], 0, 50, true);
        
        const formattedWorks = activeJobs.map(job => {
            const rawStatus = job.finishedOn ? (job.failedReason ? 'failed' : 'completed') : (job.processedOn ? 'processing' : 'pending');
            const stateMap = {
                'pending': 'pending',
                'waiting': 'pending', 
                'active': 'processing',
                'processing': 'processing',
                'completed': 'Success',
                'failed': 'failed' // Keeps anomaly audit intact
            };

            return {
                id: job.id,
                file_name: job.data?.metadata?.fileName || 'Unknown File',
                status: stateMap[rawStatus] || 'pending',
                error_message: job.failedReason || null,
                created_at: job.timestamp,
                updated_at: job.finishedOn || job.processedOn || job.timestamp
            };
        });

        res.json(formattedWorks.sort((a,b) => b.updated_at - a.updated_at));
    } catch (err) {
        console.error('[PENDING_WORKS_ERROR]:', err);
        res.status(500).json({ error: 'Pending works fetch failed' });
    }
});

module.exports = router;
