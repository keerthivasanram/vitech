'use strict';

/**
 * uploadStatusService.js
 *
 * Single source of truth for file processing state.
 * Writes to the `files` collection with a clean, well-defined schema:
 *
 *   id           {string}   - Unique job/file ID
 *   name         {string}   - Original file name
 *   path         {string}   - Absolute path on disk
 *   type         {string}   - pdf | image | dwg | dxf | docx | xlsx | csv | pptx | txt | unknown
 *   status       {string}   - pending | processing | completed | failed
 *   extracted_text {string} - Raw text extracted from the file
 *   dimensions   {Array}    - e.g. [{ raw: '2000x1200mm', L: 2, W: 1.2, H: null }]
 *   formulas     {Array}    - e.g. ['Area = L * W', '100 + 50']
 *   keywords     {Array}    - e.g. ['paint booth', 'powder coating']
 *   error        {string|null} - Error message if status = 'failed'
 *   phase        {string}   - Current processing phase (for progress tracking)
 *   progress     {number}   - 0-100
 *   client       {string}   - Client name (metadata)
 *   project      {string}   - Project name (metadata)
 *   created_at   {Date}
 *   updated_at   {Date}
 */

const { getDb } = require('../db');
const { logActivity } = require('../utils/logger');

const COLLECTION = 'files';

// ─── Type Classifier ──────────────────────────────────────────────────────────

const TYPE_MAP = {
    '.pdf':  'pdf',
    '.jpg':  'image', '.jpeg': 'image', '.png': 'image',
    '.gif':  'image', '.bmp':  'image', '.webp': 'image',
    '.tiff': 'image', '.tif':  'image', '.svg':  'image',
    '.dwg':  'dwg',
    '.dxf':  'dxf',
    '.step': 'cad',  '.stp': 'cad', '.iges': 'cad', '.igs': 'cad',
    '.stl':  'cad',  '.obj': 'cad',
    '.docx': 'docx', '.doc': 'docx',
    '.xlsx': 'xlsx', '.xls': 'xlsx',
    '.csv':  'csv',
    '.pptx': 'pptx', '.ppt': 'pptx',
    '.txt':  'txt'
};

function classifyType(fileName) {
    if (!fileName) return 'unknown';
    const ext = require('path').extname(fileName).toLowerCase();
    return TYPE_MAP[ext] || 'unknown';
}

// ─── Status Helpers ───────────────────────────────────────────────────────────

const VALID_STATUSES = new Set(['pending', 'processing', 'completed', 'failed']);

function normalizeStatus(value, fallback = 'pending') {
    return VALID_STATUSES.has(value) ? value : fallback;
}

// ─── Core Upsert ─────────────────────────────────────────────────────────────

/**
 * Create or update a record in the `files` collection.
 * Only fields that are explicitly provided in `updates` are written.
 *
 * @param {string} jobId
 * @param {object} updates
 */
async function upsertUploadStatus(jobId, updates = {}) {
    const db = getDb();

    const now = Date.now();
    const status = normalizeStatus(updates.status);
    const newProgress = Math.max(0, Math.min(100, Number(updates.progress) || 0));
    const isTerminal = status === 'completed' || status === 'failed';

    // Build the $set payload (only fields explicitly provided)
    const payload = {
        updated_at: now,
        status
    };

    if (updates.fileName  !== undefined) payload.name    = updates.fileName;
    if (updates.filePath  !== undefined) payload.path    = updates.filePath;
    if (updates.fileName  !== undefined) payload.type    = classifyType(updates.fileName);
    if (updates.client    !== undefined) payload.client  = updates.client;
    if (updates.project   !== undefined) payload.project = updates.project;
    if (updates.folder_id !== undefined) payload.folder_id = updates.folder_id || null;
    if (updates.phase     !== undefined) payload.phase   = updates.phase;
    if (updates.error     !== undefined) payload.error   = updates.error || null;

    // Structured extraction results (set once, on completion)
    if (updates.extracted_text !== undefined) payload.extracted_text = updates.extracted_text;
    if (Array.isArray(updates.dimensions))    payload.dimensions     = updates.dimensions;
    if (Array.isArray(updates.formulas))      payload.formulas       = updates.formulas;
    if (Array.isArray(updates.keywords))      payload.keywords       = updates.keywords;

    // fileId is a legacy alias kept for backward compatibility
    if (updates.fileId  !== undefined) payload.fileId  = updates.fileId;
    if (updates.batchId !== undefined) payload.batchId = updates.batchId;

    // Log state transitions for admin visibility
    if (updates.status) {
        logActivity(
            'Queue',
            `[${updates.fileName || jobId}] → ${status}${updates.phase ? ` (${updates.phase})` : ''}`,
            status === 'failed' ? 'error' : status === 'completed' ? 'success' : 'info'
        );
    }

    // Terminal states force-set progress (100% on completion/failure).
    // Intermediate updates use $max so out-of-order callbacks can never regress
    // a higher progress value back down — e.g. a slow "phase: chunks-stored (70)"
    // arriving after "phase: embedding (95)" would otherwise undo real progress.
    const updateOp = { $set: payload, $setOnInsert: { id: jobId, created_at: now } };
    if (isTerminal) {
        payload.progress = 100;
    } else {
        updateOp.$max = { progress: newProgress };
    }

    await db.collection(COLLECTION).updateOne(
        { id: jobId },
        updateOp,
        { upsert: true }
    );
}

// ─── Queries ──────────────────────────────────────────────────────────────────

/**
 * List files from the `files` collection with optional filter.
 * @param {object} filter   - Supports { client, project, status }
 * @param {object} options  - Supports { limit }
 * @returns {Promise<object[]>}
 */
async function listUploadStatuses(filter = {}, options = {}) {
    const db = getDb();
    const query = {};
    if (filter.client)  query.client  = filter.client;
    if (filter.project) query.project = filter.project;
    if (filter.status)  query.status  = filter.status;

    const limit = options.limit || 1000;

    const docs = await db.collection(COLLECTION)
        .find(query)
        .sort({ updated_at: -1, created_at: -1 })
        .limit(limit)
        .toArray();

    return docs.map(formatFileRecord);
}

/**
 * Get status summary counts.
 * @param {object} filter
 * @returns {Promise<{ files, counts, failedFiles }>}
 */
async function getUploadStatusSummary(filter = {}) {
    const files = await listUploadStatuses(filter);
    const counts = { pending: 0, processing: 0, completed: 0, failed: 0, total: files.length };

    files.forEach(f => {
        if (counts[f.status] !== undefined) counts[f.status]++;
    });

    return {
        files,
        counts,
        failedFiles: files.filter(f => f.status === 'failed')
    };
}

// ─── Bulk Insert (for large folder scans) ────────────────────────────────────

/**
 * Insert many pending-status records in one insertMany instead of N upserts.
 * Used by bulkEnqueue in queueService for 20k-file folder scans.
 */
async function bulkInsertPending(jobs) {
    if (!jobs || jobs.length === 0) return;
    const db = getDb();
    const now = Date.now();
    const docs = jobs.map(job => {
        const meta = job.data.metadata;
        return {
            id:         job.id,
            fileId:     job.id,
            name:       meta.fileName,
            path:       job.data.filePath,
            type:       classifyType(meta.fileName),
            status:     'pending',
            progress:   0,
            phase:      'queued',
            error:      null,
            client:     meta.client  || 'Unknown',
            project:    meta.project || 'Internal',
            batchId:    meta.batchId || null,
            created_at: now,
            updated_at: now
        };
    });
    await db.collection(COLLECTION).insertMany(docs, { ordered: false });
}

/**
 * Aggregate counts for a batch by batchId — used by /batch-summary/:batchId.
 */
async function getBatchSummary(batchId) {
    const db = getDb();
    const counts = { pending: 0, processing: 0, completed: 0, failed: 0, total: 0 };
    const agg = await db.collection(COLLECTION).aggregate([
        { $match: { batchId } },
        { $group: { _id: '$status', count: { $sum: 1 } } }
    ]).toArray();
    agg.forEach(row => { if (counts[row._id] !== undefined) counts[row._id] = row.count; });
    counts.total = counts.pending + counts.processing + counts.completed + counts.failed;
    const done = counts.completed + counts.failed;
    counts.progress = counts.total > 0 ? Math.round((done / counts.total) * 100) : 0;
    const failedFiles = await db.collection(COLLECTION)
        .find({ batchId, status: 'failed' }, { projection: { name: 1, error: 1, _id: 0 } })
        .toArray();
    return { ...counts, failedFiles };
}

// ─── Formatter ────────────────────────────────────────────────────────────────

/**
 * Normalize a raw MongoDB document into the clean `files` schema shape.
 */
function formatFileRecord(doc) {
    return {
        id:             doc.id,
        jobId:          doc.id,
        fileId:         doc.fileId || doc.id,
        name:           doc.name   || doc.fileName || 'Unknown',
        path:           doc.path   || '',
        type:           doc.type   || 'unknown',
        status:         normalizeStatus(doc.status, 'processing'),
        extracted_text: doc.extracted_text || null,
        dimensions:     Array.isArray(doc.dimensions) ? doc.dimensions : [],
        formulas:       Array.isArray(doc.formulas)   ? doc.formulas   : [],
        keywords:       Array.isArray(doc.keywords)   ? doc.keywords   : [],
        error:          doc.error || null,
        phase:          doc.phase || null,
        progress:       Math.max(0, Math.min(100, Number(doc.progress) || 0)),
        client:         doc.client  || '',
        project:        doc.project || '',
        created_at:     doc.created_at || doc.timestamp || Date.now(),
        updated_at:     doc.updated_at || doc.timestamp || Date.now()
    };
}

module.exports = {
    upsertUploadStatus,
    listUploadStatuses,
    getUploadStatusSummary,
    bulkInsertPending,
    getBatchSummary,
    formatFileRecord
};
