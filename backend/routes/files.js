const express = require('express');
const router = express.Router();
const { getDb } = require('../db');

/**
 * GET /api/files
 * List all files with their statuses
 */
router.get('/', async (req, res) => {
    try {
        const db = getDb();
        const limit = Number(req.query.limit) || 100;
        const page = Number(req.query.page) || 1;
        const skip = (page - 1) * limit;
        
        let query = {};
        if (req.query.status) query.status = req.query.status;

        const files = await db.collection('files')
            .find(query)
            .sort({ created_at: -1 })
            .skip(skip)
            .limit(limit)
            .toArray();
            
        res.json({ success: true, files });
    } catch (err) {
        console.error('[FILES_API_ERROR]:', err);
        res.status(500).json({ error: 'Failed to fetch files' });
    }
});

/**
 * GET /api/files/status
 * Get pending/processing/completed/failed counts
 */
router.get('/status', async (req, res) => {
    try {
        const db = getDb();
        const files = await db.collection('files').find({}).toArray();
        
        const counts = {
            pending: 0,
            processing: 0,
            completed: 0,
            failed: 0,
            total: files.length
        };

        files.forEach((file) => {
            if (counts[file.status] !== undefined) {
                counts[file.status]++;
            }
        });

        res.json({ success: true, counts });
    } catch (err) {
        console.error('[FILES_STATUS_ERROR]:', err);
        res.status(500).json({ error: 'Failed to fetch files status summary' });
    }
});

/**
 * PUT /api/files/:fileId/move
 * Update client and/or project metadata on a file (moves it between groups).
 */
router.put('/:fileId/move', async (req, res) => {
    const { fileId } = req.params;
    const { client, project } = req.body;
    if (client === undefined && project === undefined)
        return res.status(400).json({ error: 'Provide client or project to update' });

    const db = getDb();
    const { ObjectId } = require('mongodb');

    const docSet = {};
    const assetSet = {};
    const fileSet = {};
    if (client !== undefined)  { docSet.client = client;  assetSet['metadata.client']  = client;  fileSet.client  = client; }
    if (project !== undefined) { docSet.project = project; assetSet['metadata.project'] = project; fileSet.project = project; }

    const docQuery   = { $or: [{ original_id: fileId }] };
    const assetQuery = { $or: [{ originalId:  fileId }] };
    try {
        if (fileId.length === 24) {
            const oid = new ObjectId(fileId);
            docQuery.$or.push({ _id: oid });
            assetQuery.$or.push({ _id: oid });
        }
    } catch {}

    const [docRes, assetRes] = await Promise.all([
        db.collection('documents').updateOne(docQuery,   { $set: docSet }),
        db.collection('assets').updateOne(assetQuery,    { $set: assetSet })
    ]);
    await db.collection('files').updateOne({ id: fileId }, { $set: fileSet });

    const updated = docRes.modifiedCount + assetRes.modifiedCount;
    if (updated === 0) return res.status(404).json({ error: 'File not found' });

    // Sync chunks metadata so search-by-project stays accurate
    if (project !== undefined) {
        const chunkDoc = await db.collection('documents').findOne(docQuery, { projection: { _id: 1 } });
        if (chunkDoc) {
            await db.collection('chunks').updateMany(
                { document_id: chunkDoc._id },
                { $set: { 'metadata.project_no': project } }
            );
        }
    }

    // Sync doc_metadata
    const metaSet = {};
    if (client !== undefined)  metaSet.clientName  = client;
    if (project !== undefined) metaSet.projectName = project;
    if (Object.keys(metaSet).length > 0) {
        await db.collection('doc_metadata').updateOne({ originalId: fileId }, { $set: metaSet });
    }

    res.json({ success: true });
});

/**
 * DELETE /api/files/:fileId
 * Permanently remove a file from all collections and disk.
 */
router.delete('/:fileId', async (req, res) => {
    const { fileId } = req.params;
    const db = getDb();
    const { ObjectId } = require('mongodb');
    const path = require('path');
    const fs   = require('fs');

    const docQuery   = { $or: [{ original_id: fileId }] };
    const assetQuery = { $or: [{ originalId:  fileId }] };
    try {
        if (fileId.length === 24) {
            const oid = new ObjectId(fileId);
            docQuery.$or.push({ _id: oid });
            assetQuery.$or.push({ _id: oid });
        }
    } catch {}

    const [doc, asset] = await Promise.all([
        db.collection('documents').findOne(docQuery),
        db.collection('assets').findOne(assetQuery)
    ]);

    const filePath = doc?.path || asset?.filePath || null;

    // Build chunk query using the numeric _id so the type matches what fileProcessor stored
    const chunkIds = [];
    if (doc)   chunkIds.push({ document_id: doc._id }, { file_id: doc._id });
    if (asset) chunkIds.push({ file_id: asset.originalId });

    await Promise.all([
        db.collection('documents').deleteOne(docQuery),
        db.collection('assets').deleteOne(assetQuery),
        db.collection('files').deleteOne({ id: fileId }),
        chunkIds.length > 0
            ? db.collection('chunks').deleteMany({ $or: chunkIds })
            : Promise.resolve(),
        db.collection('doc_metadata').deleteOne({ originalId: fileId })
    ]);

    if (filePath) {
        try { if (fs.existsSync(filePath)) fs.unlinkSync(filePath); } catch {}
    }

    res.json({ success: true });
});

/**
 * GET /api/files/:id
 * Get detailed data for a specific file
 */
router.get('/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const db = getDb();
        
        const file = await db.collection('files').findOne({ id });
        
        if (!file) {
            return res.status(404).json({ success: false, error: 'File not found' });
        }
        
        res.json({ success: true, file });
    } catch (err) {
        console.error('[FILES_GET_ERROR]:', err);
        res.status(500).json({ error: 'Failed to fetch file details' });
    }
});

module.exports = router;
