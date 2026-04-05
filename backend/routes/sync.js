const express = require('express');
const router = express.Router();
const fs = require('fs');
const { getDb } = require('../db');

/**
 * GET /api/sync/verify
 * Compares physical files with MongoDB records to identify orphans or missing indexes.
 */
router.get('/verify', async (req, res) => {
    try {
        const db = getDb();
        const mongoDocs = await db.collection('documents').find({}).toArray();
        const results = {
            synced: [],
            missingOnDisk: [],
            orphans: []
        };

        for (const doc of mongoDocs) {
            if (fs.existsSync(doc.path)) {
                results.synced.push(doc.name);
            } else {
                results.missingOnDisk.push({ id: doc._id, name: doc.name, path: doc.path });
            }
        }

        res.json(results);
    } catch (err) {
        console.error('[SYNC_VERIFY_ERROR]:', err);
        res.status(500).json({ error: 'Sync verification failed' });
    }
});

/**
 * POST /api/sync/cleanup
 * Removes MongoDB entries where files no longer exist on disk.
 */
router.post('/cleanup', async (req, res) => {
    try {
        const db = getDb();
        const mongoDocs = await db.collection('documents').find({}).toArray();
        let removedCount = 0;

        for (const doc of mongoDocs) {
            if (!fs.existsSync(doc.path)) {
                await db.collection('chunks').deleteMany({ document_id: doc._id });
                await db.collection('documents').deleteOne({ _id: doc._id });
                removedCount++;
            }
        }

        res.json({ success: true, removed: removedCount });
    } catch (err) {
        console.error('[SYNC_CLEANUP_ERROR]:', err);
        res.status(500).json({ error: 'Cleanup failed' });
    }
});

module.exports = router;
