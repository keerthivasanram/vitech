const express = require('express');
const router = express.Router();
const { z } = require('zod');
const validate = require('../middleware/validate');
const { getDb } = require('../db');
const { invalidateConfig } = require('../utils/config');

const settingsSchema = z.looseObject({
    settings: z.record(z.string(), z.string()).optional()
});

/**
 * Sensible defaults seeded into the DB on first GET if keys are absent.
 * All values are strings for uniformity with MongoDB storage.
 */
const DEFAULT_SETTINGS = {
    workspace_name:                 'Vitech Intelligence',
    data_storage_path:              '',
    max_file_size:                  '100',
    auto_process_toggle:            'false',
    allowed_file_types:             'PDF,DOCX,DOC,TXT,CSV,XLSX,XLS,PPTX,PPT,DWG,DXF,SLDPRT,SLDASM,SLDDRW,PRT,ASM,IPT,IAM,CATPART,CATPRODUCT,3DS,SAT,FBX,DAE,JPG,JPEG,PNG',
    ai_model_type:                  'Local LLM',
    embedding_model:                'bge-large-en',
    ai_response_mode:               'Balanced',
    ai_temperature:                 '0.7',
    ai_max_tokens:                  '2048',
    search_top_k:                   '5',
    search_similarity_threshold:    '0.7',
    chunk_size:                     '500',
    chunk_overlap:                  '50',
    search_semantic_enabled:        'true',
    search_keyword_enabled:         'true',
    hybrid_toggle:                  'false',
    batch_size:                     '10',
    processing_reprocess_strategy:  'New Documents Only',
    processing_auto_chunking:       'true',
    processing_queue_enabled:       'true',
    security_admin_access_enabled:  'false',
    security_api_key:               '',
    security_rate_limit:            '60',
    security_data_retention:        '365',
};

/**
 * GET /api/settings
 * Returns all settings merged with defaults, plus live monitoring stats.
 * Any missing keys are silently seeded into the DB on first load.
 */
router.get('/', async (req, res) => {
    try {
        const db = getDb();
        const stored = await db.collection('system_settings').find({}).toArray();
        const storedMap = {};
        stored.forEach(s => { storedMap[s.key] = s.value; });

        // Seed missing defaults (fire-and-forget — never blocks the response)
        const missing = Object.entries(DEFAULT_SETTINGS).filter(([k]) => !(k in storedMap));
        if (missing.length > 0) {
            const ops = missing.map(([key, value]) => ({
                updateOne: {
                    filter: { key },
                    update: { $setOnInsert: { key, value, updated_at: new Date() } },
                    upsert: true
                }
            }));
            db.collection('system_settings').bulkWrite(ops).catch(() => {});
        }

        // Stored values override defaults
        const settings = { ...DEFAULT_SETTINGS, ...storedMap };

        const [docCount, assetCount, chunkCount, failedCount] = await Promise.all([
            db.collection('documents').countDocuments(),
            db.collection('assets').countDocuments(),
            db.collection('chunks').countDocuments(),
            db.collection('processing_queue').countDocuments({ status: 'failed' })
        ]);

        res.json({
            settings,
            monitoring: {
                documents:       docCount + assetCount, // Total files across all clusters
                chunks:          chunkCount,
                failedJobsCount: failedCount,
                llmStatus:       'Active',
                lastScanned:     new Date().toISOString()
            }
        });
    } catch (err) {
        console.error('[SETTINGS_GET_ERROR]:', err);
        res.status(500).json({ error: 'Failed to fetch settings' });
    }
});

/**
 * POST /api/settings
 * Upserts one or many setting keys.
 * Accepts: { settings: { key: value } }  OR  flat { key: value }
 */
router.post('/', validate(settingsSchema), async (req, res) => {
    try {
        const db = getDb();
        const incoming = req.body.settings || req.body;
        const ops = Object.entries(incoming).map(([key, value]) => ({
            updateOne: {
                filter: { key },
                update: { $set: { key, value: String(value), updated_at: new Date() } },
                upsert: true
            }
        }));

        if (ops.length > 0) {
            await db.collection('system_settings').bulkWrite(ops);
            invalidateConfig();
        }

        res.json({ success: true });
    } catch (err) {
        console.error('[SETTINGS_POST_ERROR]:', err);
        res.status(500).json({ error: 'Failed to update settings' });
    }
});

module.exports = router;
