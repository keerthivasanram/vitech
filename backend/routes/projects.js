const express = require('express');
const router = express.Router();
const { getDb } = require('../db');

/**
 * GET /api/projects
 * Aggregates unique projects from both documents and assets collections.
 */
router.get('/', async (req, res) => {
    try {
        const db = getDb();

        const [docProjects, assetProjects, namedProjects] = await Promise.all([
            db.collection('documents').aggregate([
                { $match: { project: { $nin: [null, ''] } } },
                { $group: { _id: '$project', docs: { $sum: 1 }, lastDate: { $max: '$date' } } }
            ]).toArray(),
            db.collection('assets').aggregate([
                { $match: { 'metadata.project': { $nin: [null, ''] } } },
                { $group: { _id: '$metadata.project', docs: { $sum: 1 }, lastDate: { $max: '$metadata.uploadedAt' } } }
            ]).toArray(),
            db.collection('projects').find({}).toArray()
        ]);

        const merged = {};
        for (const p of docProjects) {
            merged[p._id] = { name: p._id, docs: p.docs, lastDate: p.lastDate };
        }
        for (const p of assetProjects) {
            if (merged[p._id]) {
                merged[p._id].docs += p.docs;
                if (!merged[p._id].lastDate || (p.lastDate && p.lastDate > merged[p._id].lastDate))
                    merged[p._id].lastDate = p.lastDate;
            } else {
                merged[p._id] = { name: p._id, docs: p.docs, lastDate: p.lastDate };
            }
        }
        for (const np of namedProjects) {
            if (!merged[np.name]) merged[np.name] = { name: np.name, docs: 0, lastDate: np.createdAt || null };
        }

        const projects = Object.values(merged)
            .sort((a, b) => (b.lastDate || 0) - (a.lastDate || 0))
            .map(p => ({ name: p.name, docs: p.docs, lastActivity: p.lastDate }));

        res.json(projects);
    } catch (err) {
        console.error('[PROJECTS_FETCH_ERROR]:', err);
        res.status(500).json({ error: 'Failed to aggregate project data' });
    }
});

/**
 * GET /api/projects/:projectName/documents
 * Returns all files for a project from both documents and assets.
 */
router.get('/:projectName/documents', async (req, res) => {
    const { projectName } = req.params;
    try {
        const db = getDb();

        const [docs, assets] = await Promise.all([
            db.collection('documents')
                .find({ project: projectName })
                .sort({ date: -1 })
                .toArray(),
            db.collection('assets')
                .find({ 'metadata.project': projectName })
                .project({ fileName: 1, filePath: 1, originalId: 1, 'metadata.uploadedAt': 1, 'metadata.size': 1, 'metadata.client': 1 })
                .sort({ 'metadata.uploadedAt': -1 })
                .toArray()
        ]);

        const formattedDocs = docs.map(row => ({
            id:      row.original_id || row._id.toString(),
            name:    row.name,
            path:    row.path,
            date:    row.date ? new Date(row.date).toISOString().split('T')[0] : 'N/A',
            size:    row.size || null,
            client:  row.client || '',
            status:  row.status || 'Indexed'
        }));

        const formattedAssets = assets.map(a => {
            const sizeBytes = a.metadata?.size;
            return {
                id:     a.originalId || a._id.toString(),
                name:   a.fileName,
                path:   a.filePath,
                date:   a.metadata?.uploadedAt ? new Date(a.metadata.uploadedAt).toISOString().split('T')[0] : 'N/A',
                size:   sizeBytes ? `${(sizeBytes / 1024 / 1024).toFixed(1)} MB` : null,
                client: a.metadata?.client || '',
                status: 'Indexed'
            };
        });

        res.json([...formattedDocs, ...formattedAssets]);
    } catch (err) {
        console.error('[PROJECT_DOCS_ERROR]:', err);
        res.status(500).json({ error: 'Failed to fetch project documents' });
    }
});

/**
 * GET /api/projects/:projectName/files
 * Returns files grouped by year → file extension.
 */
router.get('/:projectName/files', async (req, res) => {
    const { projectName } = req.params;
    try {
        const db = getDb();

        const [docs, assets] = await Promise.all([
            db.collection('documents')
                .find({ project: projectName })
                .project({ name: 1, path: 1, date: 1, size: 1, client: 1, status: 1, original_id: 1 })
                .sort({ date: -1 })
                .toArray(),
            db.collection('assets')
                .find({ 'metadata.project': projectName })
                .project({ fileName: 1, filePath: 1, originalId: 1, 'metadata.uploadedAt': 1, 'metadata.size': 1, 'metadata.client': 1 })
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
                id:     d.original_id || d._id.toString(),
                name:   d.name,
                path:   d.path,
                client: d.client || '',
                size:   d.size || null,
                status: d.status || 'Indexed',
                date:   d.date ? new Date(d.date).toISOString().split('T')[0] : null
            });
        }

        for (const a of assets) {
            const year = a.metadata?.uploadedAt ? new Date(a.metadata.uploadedAt).getFullYear().toString() : 'Unknown';
            const ext  = (a.fileName || '').split('.').pop().toLowerCase() || 'unknown';
            const sizeBytes = a.metadata?.size;
            addToGroup(year, ext, {
                id:     a.originalId || a._id.toString(),
                name:   a.fileName,
                path:   a.filePath,
                client: a.metadata?.client || '',
                size:   sizeBytes ? `${(sizeBytes / 1024 / 1024).toFixed(1)} MB` : null,
                status: 'Indexed',
                date:   a.metadata?.uploadedAt ? new Date(a.metadata.uploadedAt).toISOString().split('T')[0] : null
            });
        }

        const sorted = Object.fromEntries(
            Object.entries(grouped).sort(([a], [b]) => {
                if (a === 'Unknown') return 1;
                if (b === 'Unknown') return -1;
                return Number(b) - Number(a);
            })
        );

        res.json(sorted);
    } catch (err) {
        console.error('[PROJECT_FILES_GROUPED_ERROR]:', err);
        res.status(500).json({ error: 'Failed to fetch grouped project files' });
    }
});

/**
 * POST /api/projects
 * Create a named project (shows in list even with 0 files).
 */
router.post('/', async (req, res) => {
    const { name } = req.body;
    if (!name?.trim()) return res.status(400).json({ error: 'Project name is required' });
    const db = getDb();
    await db.collection('projects').updateOne(
        { name: name.trim() },
        { $setOnInsert: { name: name.trim(), createdAt: new Date() } },
        { upsert: true }
    );
    res.json({ success: true, name: name.trim() });
});

/**
 * DELETE /api/projects/:projectName
 * Delete a project and all its associated files.
 */
router.delete('/:projectName', async (req, res) => {
    const { projectName } = req.params;
    const db = getDb();
    const fs = require('fs');

    const [docs, assets] = await Promise.all([
        db.collection('documents').find({ project: projectName }).project({ path: 1, original_id: 1, _id: 1 }).toArray(),
        db.collection('assets').find({ 'metadata.project': projectName }).project({ filePath: 1, originalId: 1, _id: 1 }).toArray()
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
        db.collection('documents').deleteMany({ project: projectName }),
        db.collection('assets').deleteMany({ 'metadata.project': projectName }),
        db.collection('files').deleteMany({ project: projectName }),
        docIds.length > 0 ? db.collection('chunks').deleteMany({ document_id: { $in: docIds } }) : Promise.resolve(),
        db.collection('doc_metadata').deleteMany({ projectName: projectName }),
        db.collection('projects').deleteOne({ name: projectName })
    ]);

    for (const p of filePaths) {
        try { if (p && fs.existsSync(p)) fs.unlinkSync(p); } catch {}
    }

    res.json({ success: true, deletedFiles: fileIds.length });
});

router.put('/:projectName/rename', async (req, res) => {
    const oldName = decodeURIComponent(req.params.projectName);
    const { newName } = req.body;
    if (!newName || !newName.trim()) return res.status(400).json({ error: 'newName required' });
    const trimmed = newName.trim();
    const db = getDb();
    await Promise.all([
        db.collection('projects').updateOne({ name: oldName }, { $set: { name: trimmed } }),
        db.collection('documents').updateMany({ project: oldName }, { $set: { project: trimmed } }),
        db.collection('assets').updateMany({ 'metadata.project': oldName }, { $set: { 'metadata.project': trimmed } }),
        db.collection('files').updateMany({ project: oldName }, { $set: { project: trimmed } }),
        db.collection('doc_metadata').updateMany({ projectName: oldName }, { $set: { projectName: trimmed } }),
        db.collection('chunks').updateMany({ 'metadata.project_no': oldName }, { $set: { 'metadata.project_no': trimmed } }),
    ]);
    res.json({ success: true, name: trimmed });
});

module.exports = router;
