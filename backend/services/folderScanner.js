const fs = require('fs');
const path = require('path');
const db = require('../db');
const { bulkEnqueue } = require('./queueService');

const SUPPORTED_EXTENSIONS = new Set([
    '.pdf', '.docx', '.doc', '.txt', '.csv', '.xlsx', '.xls', '.pptx',
    '.jpg', '.jpeg', '.png', '.gif', '.bmp', '.webp', '.tiff', '.tif', '.svg',
    '.dwg', '.dxf', '.sldprt', '.sldasm', '.slddrw', '.prt', '.asm',
    '.ipt', '.iam', '.catpart', '.catproduct', '.3ds', '.sat', '.fbx', '.dae',
    '.step', '.stp', '.iges', '.igs', '.stl', '.obj'
]);

/**
 * Recursively scans a folder and bulk-enqueues supported files.
 * Two-pass approach: collect first (no DB), then batch duplicate-check and bulk-insert.
 *
 * @param {string} folderPath
 * @param {object} metadata - { client, project, year, productName, productSize, keywords }
 * @returns {Promise<{totalFiles, addedFiles, batchId}>}
 */
const scanFolder = async (folderPath, metadata = {}) => {
    const database = db.getDb();
    const batchId = Date.now().toString(36) + '-' + Math.random().toString(36).substr(2, 8);

    if (!fs.existsSync(folderPath)) throw new Error(`Folder path does not exist: ${folderPath}`);

    // ── Pass 1: Collect all valid file paths (synchronous, no DB calls) ────────
    const collected = [];
    const collectFiles = (dir) => {
        let entries;
        try { entries = fs.readdirSync(dir, { withFileTypes: true }); }
        catch { return; } // skip unreadable dirs
        for (const entry of entries) {
            const fullPath = path.join(dir, entry.name);
            if (entry.isDirectory()) {
                collectFiles(fullPath);
            } else {
                const ext = path.extname(entry.name).toLowerCase();
                if (SUPPORTED_EXTENSIONS.has(ext)) {
                    collected.push({ filePath: fullPath, fileName: entry.name });
                }
            }
        }
    };
    collectFiles(folderPath);

    const totalFiles = collected.length;
    if (totalFiles === 0) return { totalFiles: 0, addedFiles: 0, batchId };

    // ── Batch duplicate check — 1 query instead of N findOne calls ───────────
    const fileNames = collected.map(f => f.fileName);
    const existingDocs = await database.collection('documents')
        .find({ name: { $in: fileNames } }, { projection: { name: 1, _id: 0 } })
        .toArray();
    const existingNames = new Set(existingDocs.map(d => d.name));

    // ── Smart client/project detection from folder path ───────────────────────
    let resolvedClient  = metadata.client  || null;
    let resolvedProject = metadata.project || null;

    if (!resolvedClient || !resolvedProject) {
        const [knownClients, knownProjects] = await Promise.all([
            database.collection('documents').distinct('client',  { client:  { $nin: [null, '', 'Unknown', 'Bulk Ingest'] } }),
            database.collection('documents').distinct('project', { project: { $nin: [null, '', 'Internal', 'Server Repository'] } }),
        ]);
        // Sort longest-first so "Acme Corp" matches before "Acme"
        knownClients.sort((a, b)  => b.length - a.length);
        knownProjects.sort((a, b) => b.length - a.length);

        const pathLower = folderPath.toLowerCase();
        if (!resolvedClient) {
            for (const c of knownClients) {
                if (pathLower.includes(c.toLowerCase())) { resolvedClient = c; break; }
            }
        }
        if (!resolvedProject) {
            for (const p of knownProjects) {
                if (pathLower.includes(p.toLowerCase())) { resolvedProject = p; break; }
            }
        }
        resolvedClient  = resolvedClient  || 'Bulk Ingest';
        resolvedProject = resolvedProject || 'Server Repository';
        console.log(`[SCANNER] Auto-detected — client: "${resolvedClient}", project: "${resolvedProject}"`);
    }

    // ── Build job list, filter duplicates ────────────────────────────────────
    const filesToAdd = collected
        .filter(f => {
            if (existingNames.has(f.fileName)) {
                console.log(`[SCANNER] Skipped existing: ${f.fileName}`);
                return false;
            }
            return true;
        })
        .map(f => ({
            filePath: f.filePath,
            metadata: {
                fileName:    f.fileName,
                client:      resolvedClient,
                project:     resolvedProject,
                year:        metadata.year        || '',
                productName: metadata.productName || '',
                productSize: metadata.productSize || '',
                keywords:    metadata.keywords    || '',
            }
        }));

    // ── Single bulk enqueue (1 insertMany instead of N upserts) ─────────────
    if (filesToAdd.length > 0) {
        await bulkEnqueue(filesToAdd, batchId);
    }

    console.log(`[SCANNER] ${totalFiles} found, ${filesToAdd.length} queued (batchId: ${batchId})`);
    return { totalFiles, addedFiles: filesToAdd.length, batchId };
};

/**
 * Preview folder contents without enqueuing — groups files by extension.
 * @param {string} folderPath
 * @returns {Promise<{totalFiles, counts}>}
 */
const previewFolder = async (folderPath) => {
    if (!fs.existsSync(folderPath)) throw new Error(`Folder path does not exist: ${folderPath}`);

    let totalFiles = 0;
    const counts = {};

    const traverse = (dir) => {
        let entries;
        try { entries = fs.readdirSync(dir, { withFileTypes: true }); }
        catch { return; }
        for (const entry of entries) {
            if (entry.isDirectory()) {
                traverse(path.join(dir, entry.name));
            } else {
                const ext = path.extname(entry.name).toLowerCase();
                if (SUPPORTED_EXTENSIONS.has(ext)) {
                    totalFiles++;
                    const type = ext.substring(1);
                    counts[type] = (counts[type] || 0) + 1;
                }
            }
        }
    };

    traverse(folderPath);
    return { totalFiles, counts };
};

module.exports = { scanFolder, previewFolder };
