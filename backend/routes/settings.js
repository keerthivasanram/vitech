const express = require('express');
const router = express.Router();
const { getDb } = require('../db');

/**
 * GET /api/settings
 * Fetch settings from MongoDB.
 */
router.get('/', async (req, res) => {
    try {
        const db = getDb();
        const settings = await db.collection('system_settings').find({}).toArray();
        const settingsMap = {};
        settings.forEach(s => settingsMap[s.key] = s.value);
        
        // Add DB Stats
        const docCount = await db.collection('documents').countDocuments();
        const chunkCount = await db.collection('chunks').countDocuments();
        const failedCount = await db.collection('processing_queue').countDocuments({ status: 'failed' });

        res.json({
            settings: settingsMap,
            monitoring: {
                documents: docCount,
                chunks: chunkCount,
                failedJobsCount: failedCount,
                llmStatus: 'Active',
                lastScanned: new Date().toISOString()
            }
        });
    } catch (err) {
        res.status(500).json({ error: 'Failed to fetch settings' });
    }
});

/**
 * POST /api/settings
 * Update system settings.
 */
router.post('/', async (req, res) => {
    try {
        const db = getDb();
        const settings = req.body.settings || req.body;
        
        for (const [key, value] of Object.entries(settings)) {
            await db.collection('system_settings').updateOne(
                { key },
                { $set: { value, updated_at: new Date() } },
                { upsert: true }
            );
        }
        
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: 'Failed to update settings' });
    }
});

module.exports = router;
