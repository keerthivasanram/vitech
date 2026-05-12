const express = require('express');
const router = express.Router();
const { getDb } = require('../db');

/**
 * GET /api/clients
 * Aggregates all unique clients using MongoDB aggregation.
 */
router.get('/', async (req, res) => {
    try {
        const db = getDb();

        const [docClients, assetClients, namedClients] = await Promise.all([
            db.collection('documents').aggregate([
                { $match: { client: { $nin: [null, ''] } } },
                { $group: { _id: '$client', docs: { $sum: 1 }, lastDate: { $max: '$date' } } }
            ]).toArray(),
            db.collection('assets').aggregate([
                { $match: { 'metadata.client': { $nin: [null, ''] } } },
                { $group: { _id: '$metadata.client', docs: { $sum: 1 }, lastDate: { $max: '$metadata.uploadedAt' } } }
            ]).toArray(),
            db.collection('clients').find({}).toArray()
        ]);

        const merged = {};
        for (const c of docClients) {
            merged[c._id] = { name: c._id, docs: c.docs, lastDate: c.lastDate };
        }
        for (const c of assetClients) {
            if (merged[c._id]) {
                merged[c._id].docs += c.docs;
                if (!merged[c._id].lastDate || (c.lastDate && c.lastDate > merged[c._id].lastDate))
                    merged[c._id].lastDate = c.lastDate;
            } else {
                merged[c._id] = { name: c._id, docs: c.docs, lastDate: c.lastDate };
            }
        }
        // Include manually-created clients even if they have 0 files yet
        for (const nc of namedClients) {
            if (!merged[nc.name]) merged[nc.name] = { name: nc.name, docs: 0, lastDate: nc.createdAt || null };
        }

        const clients = Object.values(merged)
            .sort((a, b) => (b.lastDate || 0) - (a.lastDate || 0))
            .map(c => ({ name: c.name, docs: c.docs, lastActivity: c.lastDate }));

        res.json(clients);
    } catch (err) {
        console.error('[CLIENTS_FETCH_ERROR]:', err);
        res.status(500).json({ error: 'Failed to aggregate client data' });
    }
});

/**
 * GET /api/clients/:clientName/documents
 * Fetches all documents for a specific client.
 */
router.get('/:clientName/documents', async (req, res) => {
    const { clientName } = req.params;
    try {
        const db = getDb();

        const [docs, assets] = await Promise.all([
            db.collection('documents')
                .find({ client: clientName })
                .sort({ date: -1 })
                .toArray(),
            db.collection('assets')
                .find({ 'metadata.client': clientName })
                .project({ fileName: 1, filePath: 1, originalId: 1, 'metadata.uploadedAt': 1, 'metadata.size': 1, 'metadata.project': 1 })
                .sort({ 'metadata.uploadedAt': -1 })
                .toArray()
        ]);

        const formattedDocs = docs.map(row => ({
            ...row,
            id:   row.original_id || row._id.toString(),
            name: row.name,
            path: row.path,
            date: row.date ? new Date(row.date).toISOString().split('T')[0] : 'N/A',
            size: row.size || null,
            project: row.project || ''
        }));

        const formattedAssets = assets.map(a => {
            const sizeBytes = a.metadata?.size;
            return {
                id:      a.originalId || a._id.toString(),
                name:    a.fileName,
                path:    a.filePath,
                date:    a.metadata?.uploadedAt ? new Date(a.metadata.uploadedAt).toISOString().split('T')[0] : 'N/A',
                size:    sizeBytes ? `${(sizeBytes / 1024 / 1024).toFixed(1)} MB` : null,
                project: a.metadata?.project || '',
                status:  'Indexed'
            };
        });

        res.json([...formattedDocs, ...formattedAssets]);
    } catch (err) {
        console.error('[CLIENT_DOCS_ERROR]:', err);
        res.status(500).json({ error: 'Failed to fetch client documents' });
    }
});

/**
 * GET /api/clients/:clientName/files
 * Returns files grouped by year then file type.
 * Response: { "2026": { "pdf": [...], "docx": [...] }, "2025": { ... } }
 */
router.get('/:clientName/files', async (req, res) => {
    const { clientName } = req.params;
    try {
        const db = getDb();

        const [docs, assets] = await Promise.all([
            db.collection('documents')
                .find({ client: clientName })
                .project({ name: 1, path: 1, date: 1, size: 1, project: 1, status: 1, original_id: 1 })
                .sort({ date: -1 })
                .toArray(),
            db.collection('assets')
                .find({ 'metadata.client': clientName })
                .project({ fileName: 1, filePath: 1, originalId: 1, type: 1, 'metadata.uploadedAt': 1, 'metadata.size': 1, 'metadata.project': 1 })
                .sort({ 'metadata.uploadedAt': -1 })
                .toArray()
        ]);

        const grouped = {};

        const addToGroup = (year, ext, file) => {
            if (!grouped[year]) grouped[year] = {};
            if (!grouped[year][ext]) grouped[year][ext] = [];
            grouped[year][ext].push(file);
        };

        for (const d of docs) {
            const year = d.date ? new Date(d.date).getFullYear().toString() : 'Unknown';
            const ext  = (d.name || '').split('.').pop().toLowerCase() || 'unknown';
            addToGroup(year, ext, {
                id:      d.original_id || d._id.toString(),
                name:    d.name,
                path:    d.path,
                project: d.project || '',
                size:    d.size || null,
                status:  d.status || 'Indexed',
                date:    d.date ? new Date(d.date).toISOString().split('T')[0] : null
            });
        }

        for (const a of assets) {
            const year = a.metadata?.uploadedAt ? new Date(a.metadata.uploadedAt).getFullYear().toString() : 'Unknown';
            const ext  = (a.fileName || '').split('.').pop().toLowerCase() || 'unknown';
            const sizeBytes = a.metadata?.size;
            addToGroup(year, ext, {
                id:      a.originalId || a._id.toString(),
                name:    a.fileName,
                path:    a.filePath,
                project: a.metadata?.project || '',
                size:    sizeBytes ? `${(sizeBytes / 1024 / 1024).toFixed(1)} MB` : null,
                status:  'Indexed',
                date:    a.metadata?.uploadedAt ? new Date(a.metadata.uploadedAt).toISOString().split('T')[0] : null
            });
        }

        // Sort years descending, Unknown always last
        const sorted = Object.fromEntries(
            Object.entries(grouped).sort(([a], [b]) => {
                if (a === 'Unknown') return 1;
                if (b === 'Unknown') return -1;
                return Number(b) - Number(a);
            })
        );

        res.json(sorted);
    } catch (err) {
        console.error('[CLIENT_FILES_GROUPED_ERROR]:', err);
        res.status(500).json({ error: 'Failed to fetch grouped client files' });
    }
});

/**
 * POST /api/clients
 * Create a named client (shows in list even with 0 files).
 */
router.post('/', async (req, res) => {
    const { name } = req.body;
    if (!name?.trim()) return res.status(400).json({ error: 'Client name is required' });
    const db = getDb();
    await db.collection('clients').updateOne(
        { name: name.trim() },
        { $setOnInsert: { name: name.trim(), createdAt: new Date() } },
        { upsert: true }
    );
    res.json({ success: true, name: name.trim() });
});

/**
 * DELETE /api/clients/:clientName
 * Delete a client and all its associated files.
 */
router.delete('/:clientName', async (req, res) => {
    const { clientName } = req.params;
    const db = getDb();
    const fs = require('fs');

    const [docs, assets] = await Promise.all([
        db.collection('documents').find({ client: clientName }).project({ path: 1, original_id: 1, _id: 1 }).toArray(),
        db.collection('assets').find({ 'metadata.client': clientName }).project({ filePath: 1, originalId: 1, _id: 1 }).toArray()
    ]);

    const fileIds = [
        ...docs.map(d => d.original_id || d._id.toString()),
        ...assets.map(a => a.originalId || a._id.toString())
    ];
    const filePaths = [
        ...docs.map(d => d.path).filter(Boolean),
        ...assets.map(a => a.filePath).filter(Boolean)
    ];

    // Use numeric _id for chunks (fileProcessor stores file_id as the numeric docId)
    const docIds = docs.map(d => d._id);

    await Promise.all([
        db.collection('documents').deleteMany({ client: clientName }),
        db.collection('assets').deleteMany({ 'metadata.client': clientName }),
        db.collection('files').deleteMany({ client: clientName }),
        docIds.length > 0 ? db.collection('chunks').deleteMany({ document_id: { $in: docIds } }) : Promise.resolve(),
        db.collection('doc_metadata').deleteMany({ clientName: clientName }),
        db.collection('clients').deleteOne({ name: clientName })
    ]);

    for (const p of filePaths) {
        try { if (p && fs.existsSync(p)) fs.unlinkSync(p); } catch {}
    }

    res.json({ success: true, deletedFiles: fileIds.length });
});

router.put('/:clientName/rename', async (req, res) => {
    const oldName = decodeURIComponent(req.params.clientName);
    const { newName } = req.body;
    if (!newName || !newName.trim()) return res.status(400).json({ error: 'newName required' });
    const trimmed = newName.trim();
    const db = getDb();
    await Promise.all([
        db.collection('clients').updateOne({ name: oldName }, { $set: { name: trimmed } }),
        db.collection('documents').updateMany({ client: oldName }, { $set: { client: trimmed } }),
        db.collection('assets').updateMany({ 'metadata.client': oldName }, { $set: { 'metadata.client': trimmed } }),
        db.collection('files').updateMany({ client: oldName }, { $set: { client: trimmed } }),
        db.collection('doc_metadata').updateMany({ clientName: oldName }, { $set: { clientName: trimmed } }),
    ]);
    res.json({ success: true, name: trimmed });
});

module.exports = router;
