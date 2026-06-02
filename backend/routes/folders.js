const express = require('express');
const router = express.Router();
const { ObjectId } = require('mongodb');
const path = require('path');
const fs = require('fs');
const { getDb } = require('../db');

const MAX_DEPTH = 10;

const toOid = (v) => {
    if (!v) return null;
    if (v instanceof ObjectId) return v;
    if (typeof v === 'string' && v.length === 24 && /^[0-9a-fA-F]{24}$/.test(v)) {
        try { return new ObjectId(v); } catch { return null; }
    }
    return null;
};

// parent_id query param normalisation: '', 'null', undefined → null (root); else ObjectId.
const parseParentParam = (raw) => {
    if (raw === undefined || raw === null || raw === '' || raw === 'null' || raw === 'root') return null;
    const oid = toOid(raw);
    if (!oid) throw Object.assign(new Error('Invalid parent_id'), { status: 400 });
    return oid;
};

// Resolve ancestors[] of a given folder by walking from leaf → root using its cached `ancestors`
// field; return breadcrumb [{id, name}, ...] in root → leaf order (INCLUDING the folder itself).
async function buildBreadcrumb(db, folder) {
    if (!folder) return [];
    const ids = [...(folder.ancestors || []), folder._id];
    if (ids.length === 0) return [{ id: folder._id, name: folder.name }];
    const rows = await db.collection('folders')
        .find({ _id: { $in: ids } })
        .project({ name: 1 })
        .toArray();
    const map = new Map(rows.map(r => [String(r._id), r.name]));
    return ids.map(id => ({ id: String(id), name: map.get(String(id)) || '?' }));
}

/**
 * GET /api/folders?client=X&project=Y&parent_id=Z
 * List folders + files at this level. Returns { folders, files, breadcrumb }.
 *   - parent_id omitted (or 'null'/'root') → root of (client, project).
 *   - When parent_id is set, breadcrumb is populated from that folder's ancestors.
 */
router.get('/', async (req, res) => {
    try {
        const db = getDb();
        const client = (req.query.client || '').trim() || null;
        const project = (req.query.project || '').trim() || null;
        let parent_id;
        try { parent_id = parseParentParam(req.query.parent_id); }
        catch (e) { return res.status(400).json({ error: e.message }); }

        if (!client && !project && !parent_id) {
            return res.status(400).json({ error: 'client, project, or parent_id required' });
        }

        // Folder filter — when parent_id is set, the (client, project) come from the parent itself
        // so the caller doesn't have to pass them. Otherwise honour the query: if only project is
        // supplied (Projects page scope), match folders by project regardless of which client they
        // belong to; if only client is supplied, match by client.
        let folderFilter;
        let breadcrumb = [];
        if (parent_id) {
            const parentDoc = await db.collection('folders').findOne({ _id: parent_id });
            if (!parentDoc) return res.status(404).json({ error: 'Parent folder not found' });
            folderFilter = { parent_id };
            if (parentDoc.client) folderFilter.client = parentDoc.client;
            if (parentDoc.project) folderFilter.project = parentDoc.project;
            breadcrumb = await buildBreadcrumb(db, parentDoc);
        } else {
            folderFilter = { parent_id: null };
            if (client)  folderFilter.client  = client;
            if (project) folderFilter.project = project;
        }

        const folders = await db.collection('folders')
            .find(folderFilter)
            .sort({ name: 1 })
            .toArray();

        // Counts: how many child folders + files in each listed folder (for the card subtitle).
        // One aggregation per type; small N (typically <50 per page) keeps this cheap.
        const folderIds = folders.map(f => f._id);
        const [subCounts, fileCounts] = folderIds.length === 0
            ? [[], []]
            : await Promise.all([
                db.collection('folders').aggregate([
                    { $match: { parent_id: { $in: folderIds } } },
                    { $group: { _id: '$parent_id', n: { $sum: 1 } } }
                ]).toArray(),
                db.collection('documents').aggregate([
                    { $match: { folder_id: { $in: folderIds } } },
                    { $group: { _id: '$folder_id', n: { $sum: 1 } } }
                ]).toArray()
            ]);
        const subCountMap = new Map(subCounts.map(r => [String(r._id), r.n]));
        const fileCountMap = new Map(fileCounts.map(r => [String(r._id), r.n]));

        const foldersOut = folders.map(f => ({
            id: String(f._id),
            name: f.name,
            client: f.client,
            project: f.project,
            parent_id: f.parent_id ? String(f.parent_id) : null,
            depth: f.depth || 0,
            sub_folder_count: subCountMap.get(String(f._id)) || 0,
            file_count: fileCountMap.get(String(f._id)) || 0,
            created_at: f.created_at,
            updated_at: f.updated_at
        }));

        // Files at this level — folder_id matches or is null when listing root.
        // Scope filter mirrors folderFilter (client AND/OR project AND/OR parent_id).
        const docFileFilter = {};
        if (folderFilter.client)  docFileFilter.client  = folderFilter.client;
        if (folderFilter.project) docFileFilter.project = folderFilter.project;
        if (parent_id) docFileFilter.folder_id = parent_id;
        else docFileFilter.$or = [{ folder_id: null }, { folder_id: { $exists: false } }];

        const assetFileFilter = {};
        if (folderFilter.client)  assetFileFilter['metadata.client']  = folderFilter.client;
        if (folderFilter.project) assetFileFilter['metadata.project'] = folderFilter.project;
        if (parent_id) assetFileFilter.folder_id = parent_id;
        else assetFileFilter.$or = [{ folder_id: null }, { folder_id: { $exists: false } }];

        const [docFiles, assetFiles] = await Promise.all([
            db.collection('documents')
                .find(docFileFilter)
                .project({
                    original_id: 1, name: 1, path: 1, client: 1, project: 1,
                    year: 1, productName: 1, productSize: 1, size: 1, date: 1, status: 1,
                    folder_id: 1
                })
                .sort({ date: -1, _id: -1 })
                .limit(500)
                .toArray(),
            db.collection('assets')
                .find(assetFileFilter)
                .project({
                    originalId: 1, fileName: 1, filePath: 1, type: 1, metadata: 1, folder_id: 1
                })
                .sort({ 'metadata.uploadedAt': -1, _id: -1 })
                .limit(500)
                .toArray()
        ]);

        const files = [
            ...docFiles.map(d => ({
                id: d.original_id || String(d._id),
                name: d.name,
                client: d.client,
                project: d.project,
                year: d.year,
                productName: d.productName,
                size: d.size,
                date: d.date,
                status: d.status,
                folder_id: d.folder_id ? String(d.folder_id) : null,
                kind: 'doc'
            })),
            ...assetFiles.map(a => ({
                id: a.originalId || String(a._id),
                name: a.fileName,
                client: a.metadata?.client,
                project: a.metadata?.project,
                year: a.metadata?.year,
                productName: a.metadata?.productName,
                size: a.metadata?.size,
                date: a.metadata?.uploadedAt,
                status: 'Indexed',
                folder_id: a.folder_id ? String(a.folder_id) : null,
                kind: a.type === 'IMAGE' ? 'image' : 'cad'
            }))
        ].sort((a, b) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime());

        res.json({
            success: true,
            folders: foldersOut,
            files,
            breadcrumb,
            scope: { client: folderFilter.client, project: folderFilter.project }
        });
    } catch (err) {
        console.error('[FOLDERS_LIST_ERROR]:', err);
        res.status(500).json({ error: 'Failed to list folders' });
    }
});

/**
 * GET /api/folders/:id  — single folder with its breadcrumb (root → self).
 */
router.get('/:id', async (req, res) => {
    try {
        const db = getDb();
        const oid = toOid(req.params.id);
        if (!oid) return res.status(400).json({ error: 'Invalid folder id' });
        const folder = await db.collection('folders').findOne({ _id: oid });
        if (!folder) return res.status(404).json({ error: 'Folder not found' });
        const breadcrumb = await buildBreadcrumb(db, folder);
        res.json({
            success: true,
            folder: {
                id: String(folder._id),
                name: folder.name,
                client: folder.client,
                project: folder.project,
                parent_id: folder.parent_id ? String(folder.parent_id) : null,
                depth: folder.depth || 0,
                created_at: folder.created_at,
                updated_at: folder.updated_at
            },
            breadcrumb
        });
    } catch (err) {
        console.error('[FOLDERS_GET_ERROR]:', err);
        res.status(500).json({ error: 'Failed to fetch folder' });
    }
});

/**
 * POST /api/folders { name, client, project, parent_id }
 * Creates a folder. Resolves ancestors from parent_id; enforces unique sibling name and depth ≤ 10.
 */
router.post('/', async (req, res) => {
    try {
        const db = getDb();
        const name = String(req.body.name || '').trim();
        const client = req.body.client ? String(req.body.client).trim() : null;
        const project = req.body.project ? String(req.body.project).trim() : null;
        const parent_id = req.body.parent_id ? toOid(req.body.parent_id) : null;

        if (!name) return res.status(400).json({ error: 'name required' });
        if (!client && !project && !parent_id) {
            return res.status(400).json({ error: 'client, project, or parent_id required' });
        }
        if (name.length > 100) return res.status(400).json({ error: 'name too long' });
        if (/[\\/]/.test(name)) return res.status(400).json({ error: 'name cannot contain slashes' });

        let ancestors = [];
        let depth = 0;
        let parentClient = client;
        let parentProject = project;

        if (parent_id) {
            const parent = await db.collection('folders').findOne({ _id: parent_id });
            if (!parent) return res.status(404).json({ error: 'Parent folder not found' });
            ancestors = [...(parent.ancestors || []), parent._id];
            depth = ancestors.length;
            parentClient = parent.client;
            parentProject = parent.project || null;
            if (depth > MAX_DEPTH) return res.status(400).json({ error: `Max nesting depth (${MAX_DEPTH}) exceeded` });
        }

        const doc = {
            name,
            client: parentClient,
            project: parentProject,
            parent_id: parent_id || null,
            ancestors,
            depth,
            created_at: new Date(),
            updated_at: new Date(),
            created_by: req.user?.id || req.user?.username || 'system'
        };

        try {
            const { insertedId } = await db.collection('folders').insertOne(doc);
            res.status(201).json({
                success: true,
                folder: {
                    id: String(insertedId),
                    name: doc.name,
                    client: doc.client,
                    project: doc.project,
                    parent_id: doc.parent_id ? String(doc.parent_id) : null,
                    depth: doc.depth,
                    created_at: doc.created_at,
                    updated_at: doc.updated_at
                }
            });
        } catch (e) {
            if (e.code === 11000) return res.status(409).json({ error: 'A folder with this name already exists here' });
            throw e;
        }
    } catch (err) {
        console.error('[FOLDERS_CREATE_ERROR]:', err);
        res.status(500).json({ error: 'Failed to create folder' });
    }
});

/**
 * PUT /api/folders/:id/rename { name }
 */
router.put('/:id/rename', async (req, res) => {
    try {
        const db = getDb();
        const oid = toOid(req.params.id);
        const name = String(req.body.name || '').trim();
        if (!oid) return res.status(400).json({ error: 'Invalid folder id' });
        if (!name) return res.status(400).json({ error: 'name required' });
        if (/[\\/]/.test(name)) return res.status(400).json({ error: 'name cannot contain slashes' });

        const folder = await db.collection('folders').findOne({ _id: oid });
        if (!folder) return res.status(404).json({ error: 'Folder not found' });
        if (folder.name === name) return res.json({ success: true, unchanged: true });

        try {
            await db.collection('folders').updateOne(
                { _id: oid },
                { $set: { name, updated_at: new Date() } }
            );
            res.json({ success: true });
        } catch (e) {
            if (e.code === 11000) return res.status(409).json({ error: 'A folder with this name already exists here' });
            throw e;
        }
    } catch (err) {
        console.error('[FOLDERS_RENAME_ERROR]:', err);
        res.status(500).json({ error: 'Failed to rename folder' });
    }
});

/**
 * PUT /api/folders/:id/move { new_parent_id }
 * Rewrites ancestors+depth for the folder AND all descendants. Rejects moves into self or own subtree.
 */
router.put('/:id/move', async (req, res) => {
    try {
        const db = getDb();
        const oid = toOid(req.params.id);
        if (!oid) return res.status(400).json({ error: 'Invalid folder id' });
        const new_parent_id = req.body.new_parent_id ? toOid(req.body.new_parent_id) : null;

        const folder = await db.collection('folders').findOne({ _id: oid });
        if (!folder) return res.status(404).json({ error: 'Folder not found' });

        let newAncestors = [];
        let newDepth = 0;
        let newClient = folder.client;
        let newProject = folder.project || null;
        if (new_parent_id) {
            if (String(new_parent_id) === String(oid)) {
                return res.status(400).json({ error: 'Cannot move folder into itself' });
            }
            const newParent = await db.collection('folders').findOne({ _id: new_parent_id });
            if (!newParent) return res.status(404).json({ error: 'Target parent not found' });
            // Reject move into own subtree
            if ((newParent.ancestors || []).some(a => String(a) === String(oid))) {
                return res.status(400).json({ error: 'Cannot move folder into its own descendant' });
            }
            newAncestors = [...(newParent.ancestors || []), newParent._id];
            newDepth = newAncestors.length;
            newClient = newParent.client;
            newProject = newParent.project || null;
            if (newDepth + 1 > MAX_DEPTH) {
                return res.status(400).json({ error: `Max nesting depth (${MAX_DEPTH}) would be exceeded` });
            }
        }

        // Update the folder itself
        await db.collection('folders').updateOne(
            { _id: oid },
            { $set: {
                parent_id: new_parent_id || null,
                ancestors: newAncestors,
                depth: newDepth,
                client: newClient,
                project: newProject,
                updated_at: new Date()
            }}
        );

        // Bulk-update all descendants: replace the portion of `ancestors` up to and including `oid`
        // with [...newAncestors, oid]. Use a single aggregation pipeline update so it's atomic.
        const oldPrefixLen = (folder.ancestors || []).length + 1; // +1 for oid itself
        const descendants = await db.collection('folders').find({ ancestors: oid }).toArray();
        if (descendants.length > 0) {
            const ops = descendants.map(d => {
                const tail = (d.ancestors || []).slice(oldPrefixLen);
                const newAnc = [...newAncestors, oid, ...tail];
                return {
                    updateOne: {
                        filter: { _id: d._id },
                        update: { $set: {
                            ancestors: newAnc,
                            depth: newAnc.length,
                            client: newClient,
                            project: newProject,
                            updated_at: new Date()
                        }}
                    }
                };
            });
            await db.collection('folders').bulkWrite(ops, { ordered: false });
        }

        res.json({ success: true, descendants_updated: descendants.length });
    } catch (err) {
        console.error('[FOLDERS_MOVE_ERROR]:', err);
        res.status(500).json({ error: 'Failed to move folder' });
    }
});

/**
 * DELETE /api/folders/:id?cascade=true
 * Without cascade: requires the folder to be empty (no sub-folders, no files).
 * With cascade=true: deletes all descendants AND files within (Mongo + disk).
 */
router.delete('/:id', async (req, res) => {
    try {
        const db = getDb();
        const oid = toOid(req.params.id);
        if (!oid) return res.status(400).json({ error: 'Invalid folder id' });
        const cascade = req.query.cascade === 'true' || req.query.cascade === '1';

        const folder = await db.collection('folders').findOne({ _id: oid });
        if (!folder) return res.status(404).json({ error: 'Folder not found' });

        // Find self + all descendants
        const descendants = await db.collection('folders').find({ ancestors: oid }).project({ _id: 1 }).toArray();
        const allFolderIds = [oid, ...descendants.map(d => d._id)];

        // Count contained files
        const fileCount = await db.collection('documents').countDocuments({ folder_id: { $in: allFolderIds } });
        const assetCount = await db.collection('assets').countDocuments({ folder_id: { $in: allFolderIds } });

        if (!cascade) {
            if (descendants.length > 0 || fileCount > 0 || assetCount > 0) {
                return res.status(409).json({
                    error: 'Folder not empty',
                    sub_folders: descendants.length,
                    files: fileCount + assetCount,
                    hint: 'Pass ?cascade=true to delete contents too'
                });
            }
            await db.collection('folders').deleteOne({ _id: oid });
            return res.json({ success: true, deleted: 1 });
        }

        // CASCADE — collect file paths for disk cleanup, then nuke Mongo records
        const [docs, assets] = await Promise.all([
            db.collection('documents').find({ folder_id: { $in: allFolderIds } })
                .project({ _id: 1, original_id: 1, path: 1 }).toArray(),
            db.collection('assets').find({ folder_id: { $in: allFolderIds } })
                .project({ _id: 1, originalId: 1, filePath: 1 }).toArray()
        ]);

        const docIds = docs.map(d => d._id);
        const docOriginalIds = docs.map(d => d.original_id).filter(Boolean);
        const assetOriginalIds = assets.map(a => a.originalId).filter(Boolean);
        const allFileIds = [...docOriginalIds, ...assetOriginalIds];

        await Promise.all([
            db.collection('documents').deleteMany({ folder_id: { $in: allFolderIds } }),
            db.collection('assets').deleteMany({ folder_id: { $in: allFolderIds } }),
            db.collection('files').deleteMany({ folder_id: { $in: allFolderIds } }),
            db.collection('doc_metadata').deleteMany({ folder_id: { $in: allFolderIds } }),
            docIds.length > 0
                ? db.collection('chunks').deleteMany({ $or: [
                    { document_id: { $in: docIds } },
                    { file_id: { $in: docIds } }
                ]})
                : Promise.resolve(),
            db.collection('folders').deleteMany({ _id: { $in: allFolderIds } })
        ]);

        for (const d of docs) {
            if (d.path) { try { if (fs.existsSync(d.path)) fs.unlinkSync(d.path); } catch {} }
        }
        for (const a of assets) {
            if (a.filePath) { try { if (fs.existsSync(a.filePath)) fs.unlinkSync(a.filePath); } catch {} }
        }

        res.json({
            success: true,
            deleted_folders: allFolderIds.length,
            deleted_files: allFileIds.length
        });
    } catch (err) {
        console.error('[FOLDERS_DELETE_ERROR]:', err);
        res.status(500).json({ error: 'Failed to delete folder' });
    }
});

/**
 * GET /api/folders/tree/all?client=X&project=Y
 * Returns the entire folder tree for a (client, project) — used by the move-target picker.
 */
router.get('/tree/all', async (req, res) => {
    try {
        const db = getDb();
        const client = req.query.client ? String(req.query.client).trim() : null;
        const project = req.query.project ? String(req.query.project).trim() : null;
        if (!client && !project) return res.status(400).json({ error: 'client or project required' });
        const filter = {};
        if (client)  filter.client  = client;
        if (project) filter.project = project;
        const folders = await db.collection('folders')
            .find(filter)
            .project({ name: 1, parent_id: 1, depth: 1 })
            .sort({ depth: 1, name: 1 })
            .toArray();
        res.json({
            success: true,
            folders: folders.map(f => ({
                id: String(f._id),
                name: f.name,
                parent_id: f.parent_id ? String(f.parent_id) : null,
                depth: f.depth || 0
            }))
        });
    } catch (err) {
        console.error('[FOLDERS_TREE_ERROR]:', err);
        res.status(500).json({ error: 'Failed to fetch folder tree' });
    }
});

module.exports = router;
