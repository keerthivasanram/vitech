const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { exec } = require('child_process');
const { logActivity } = require('../utils/logger');
const { enqueueDocument } = require('../services/queueService');
const { previewFolder, scanFolder } = require('../services/folderScanner');
const { processWorker } = require('../workers/processWorker');
const { getUploadStatusSummary, listUploadStatuses, upsertUploadStatus, getBatchSummary } = require('../services/uploadStatusService');

// Ensure uploads directory exists
const UPLOADS_DIR = path.join(__dirname, '../uploads');
if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const DEFAULT_ALLOWED_TYPES = 'PDF,DOCX,DOC,TXT,CSV,XLSX,XLS,PPTX,PPT,DWG,DXF,SLDPRT,SLDASM,SLDDRW,PRT,ASM,IPT,IAM,CATPART,CATPRODUCT,3DS,SAT,FBX,DAE,JPG,JPEG,PNG,STEP,STP,IGES,IGS,STL,OBJ';

const SAFE_MIMES = [
    'application/pdf',
    'application/vnd',
    'application/zip',
    'application/octet-stream',
    'text/',
    'image/',
];

const storage = multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
    filename: (_req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, uniqueSuffix + '-' + file.originalname);
    }
});

const upload = multer({
    storage,
    limits: { fileSize: 5 * 1024 * 1024 * 1024 }, // 5 GB
    fileFilter: (req, file, cb) => {
        req.rejectedFileName = file.originalname;
        const ext = path.extname(file.originalname).slice(1).toUpperCase();
        const allowed = (process.env.ALLOWED_FILE_TYPES || DEFAULT_ALLOWED_TYPES).split(',').map(t => t.trim());
        if (allowed.includes(ext)) {
            cb(null, true);
        } else {
            cb(new Error(`File type .${ext.toLowerCase()} is not allowed`));
        }
    }
});

// File types the browser can render directly. Everything else falls back to attachment
// download since the browser would just show garbage otherwise.
const PREVIEWABLE_INLINE = {
    '.pdf':  'application/pdf',
    '.png':  'image/png',
    '.jpg':  'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.gif':  'image/gif',
    '.webp': 'image/webp',
    '.svg':  'image/svg+xml',
    '.txt':  'text/plain; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.html': 'text/html; charset=utf-8',
    '.csv':  'text/csv; charset=utf-8'
};

/**
 * Stream a file to the browser with INLINE Content-Disposition for previewable types
 * (PDF, images, text) so the browser renders it in-place instead of triggering a download.
 * Binary/CAD types fall back to attachment download since the browser can't render them.
 */
function streamFileForPreview(res, filePath) {
    const ext = path.extname(filePath).toLowerCase();
    const fileName = path.basename(filePath);
    // RFC 5987 encoding so non-ASCII filenames survive ngrok / proxies cleanly
    const safeName = encodeURIComponent(fileName).replace(/['()]/g, escape).replace(/\*/g, '%2A');
    const mime = PREVIEWABLE_INLINE[ext];

    res.setHeader('ngrok-skip-browser-warning', '69420');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    if (mime) {
        res.setHeader('Content-Type', mime);
        res.setHeader('Content-Disposition', `inline; filename*=UTF-8''${safeName}`);
    } else {
        res.setHeader('Content-Type', 'application/octet-stream');
        res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${safeName}`);
    }

    const stream = fs.createReadStream(filePath);
    stream.on('error', err => {
        console.error('[STREAM_FILE_ERROR]', err.message);
        if (!res.headersSent) res.status(500).json({ success: false, error: 'Failed to stream file' });
        else res.end();
    });
    stream.pipe(res);
}

async function checkMime(filePath) {
    try {
        const { fileTypeFromFile } = await import('file-type');
        const detected = await fileTypeFromFile(filePath);
        if (!detected) return true; // unknown type — let through (text files have no magic bytes)
        return SAFE_MIMES.some(prefix => detected.mime.startsWith(prefix));
    } catch {
        return true; // if file-type fails, don't block
    }
}

/**
 * Matches filename against known client names (case-insensitive substring).
 * Sorts candidates longest-first so "Acme Corp" beats "Acme" when both match.
 */
async function detectClientFromFilename(fileName) {
    try {
        const db = require('../db').getDb();
        const clients = await db.collection('documents').distinct('client', {
            client: { $nin: [null, '', 'Unknown'] }
        });
        const nameLower = fileName.toLowerCase();
        const candidates = clients.filter(Boolean).sort((a, b) => b.length - a.length);
        for (const client of candidates) {
            if (nameLower.includes(client.toLowerCase())) return client;
        }
        return null;
    } catch {
        return null;
    }
}

router.get('/test', (req, res) => res.json({ status: 'WORKING' }));

/**
 * Standard Upload
 */
router.post('/', (req, res, next) => {
    upload.single('file')(req, res, async err => {
        if (err instanceof multer.MulterError || err) {
            const fileName = req.file?.originalname || req.rejectedFileName || 'Unknown File';
            const jobId = Date.now().toString() + '-' + Math.random().toString(36).substring(2, 7);
            const batchId = req.body?.batchId || null;

            try {
                await upsertUploadStatus(jobId, {
                    fileId: jobId,
                    fileName: fileName,
                    status: 'failed',
                    error: err.message || 'Upload rejected by security policy',
                    phase: 'upload_validation',
                    progress: 100,
                    batchId
                });
            } catch (dbErr) {
                console.error('[UPLOAD_LOG_ERROR] Could not log rejected file:', dbErr);
            }

            return res.status(400).json({ error: err.message || 'Upload rejected' });
        }
        next();
    });
}, async (req, res) => {
    if (!req.file) return res.status(400).json({ error: 'No file uploaded' });

    const filePath = req.file.path;
    const fileName = req.file.originalname;

    try {
        // File size guard using live settings
        const { getConfig } = require('../utils/config');
        const config = await getConfig();
        const maxMB = parseInt(config.max_file_size) || 5120; // default 5 GB
        if (req.file.size > maxMB * 1024 * 1024) {
            fs.unlinkSync(filePath);
            return res.status(400).json({ error: `File exceeds maximum allowed size of ${maxMB}MB` });
        }

        // MIME validation — block files that lie about their extension
        const mimeOk = await checkMime(filePath);
        if (!mimeOk) {
            fs.unlinkSync(filePath);
            const jobId = Date.now().toString() + '-' + Math.random().toString(36).substring(2, 7);
            await upsertUploadStatus(jobId, {
                fileId: jobId,
                fileName: fileName,
                status: 'failed',
                error: 'File content does not match a permitted type (MIME mismatch)',
                phase: 'mime_validation',
                progress: 100,
                batchId: req.body?.batchId || null
            });
            return res.status(400).json({ error: 'File content does not match a permitted type' });
        }

        const trim = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
        let   clientName  = trim(req.body.clientName, 100);
        if (!clientName) {
            const detected = await detectClientFromFilename(fileName);
            if (detected) {
                clientName = detected;
                console.log(`[AUTO_CLIENT] Detected "${detected}" from filename "${fileName}"`);
            } else {
                clientName = 'Unknown';
            }
        }
        const year        = trim(req.body.year, 10);
        const productName = trim(req.body.productName, 200);
        const productSize = trim(req.body.productSize, 100);
        const projectName = trim(req.body.projectName, 200) || 'Internal';
        const keywords    = trim(req.body.keywords, 500);
        const batchId     = trim(req.body.batchId, 64) || null;
        const folderId    = trim(req.body.folderId, 24) || null;     // ObjectId hex if dropping into a folder
        const originalId  = Date.now().toString() + '-' + Math.random().toString(36).substring(2, 7);

        console.log(`[QUEUE_UPLOAD] Enqueueing ${fileName} for background processing...`);
        const jobId = await enqueueDocument(filePath, {
            fileName,
            client: clientName,
            year,
            productName,
            productSize,
            project: projectName,
            keywords,
            originalId,
            batchId,
            folderId
        });

        processWorker();
        logActivity('Upload', `Enqueued file for background indexing: ${fileName}`, 'success');
        res.json({ success: true, originalId, status: 'queued', jobId, batchId });
    } catch (err) {
        console.error('[UPLOAD_ERROR]:', err);
        // Clean up the orphaned file on disk — otherwise failed uploads accumulate
        // in /uploads indefinitely and eventually exhaust disk space.
        try {
            if (filePath && fs.existsSync(filePath)) {
                fs.unlinkSync(filePath);
                console.log(`[UPLOAD_CLEANUP] Removed orphaned file after enqueue failure: ${filePath}`);
            }
        } catch (cleanupErr) {
            console.error('[UPLOAD_CLEANUP_ERROR]', cleanupErr.message);
        }
        res.status(500).json({ error: 'Background ingestion queuing failed', details: err.message });
    }
});

/**
 * Open a local file.
 * - Localhost clients: open in OS default application via exec (original behavior).
 * - Remote clients (ngrok, LAN): stream the file so the browser can open/download it.
 */
router.post('/open-local', async (req, res) => {
    const { filePath } = req.body;

    if (!filePath) {
        return res.status(400).json({ success: false, error: 'File path is required' });
    }

    try {
        const normalizedPath = path.resolve(filePath.replace(/\\/g, '/'));

        // Path traversal guard — if DATA_STORAGE_PATH is set, restrict to that base
        const ALLOWED_BASE = process.env.DATA_STORAGE_PATH ? path.resolve(process.env.DATA_STORAGE_PATH) : null;
        if (ALLOWED_BASE && !normalizedPath.startsWith(ALLOWED_BASE + path.sep) && normalizedPath !== ALLOWED_BASE) {
            return res.status(403).json({ success: false, error: 'Path not allowed' });
        }

        if (!fs.existsSync(normalizedPath)) {
            return res.status(404).json({ success: false, error: 'File does not exist on the local system' });
        }

        // Determine the real client IP.
        // When accessed via ngrok or any reverse proxy, the direct connection appears as
        // 127.0.0.1 (the proxy process), but the true client IP is in X-Forwarded-For.
        // Reading that header correctly identifies remote testers coming through ngrok.
        const forwardedFor = (req.headers['x-forwarded-for'] || '').split(',')[0].trim();
        const directIp     = req.ip || req.connection?.remoteAddress || '';
        const effectiveIp  = forwardedFor || directIp;
        const LOCAL_IPS    = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
        const isLocalClient = LOCAL_IPS.has(effectiveIp);

        if (!isLocalClient) {
            // Stream the file with INLINE disposition for browser-previewable types so the
            // browser renders it (PDF in viewer, image inline, etc.) instead of forcing a
            // download. Binary/CAD types still get attachment since the browser can't render them.
            return streamFileForPreview(res, normalizedPath);
        }

        // Localhost: open in OS default application
        let command;
        if (process.platform === 'win32') {
            command = `start "" "${normalizedPath}"`;
        } else if (process.platform === 'darwin') {
            command = `open "${normalizedPath}"`;
        } else {
            command = `xdg-open "${normalizedPath}"`;
        }

        exec(command, (error) => {
            if (error) {
                // File may be locked by the processing pipeline — fall back to streaming it to the browser.
                console.warn('[OPEN_LOCAL_FALLBACK] exec failed (file locked?), streaming instead:', error.message);
                if (!res.headersSent) {
                    return streamFileForPreview(res, normalizedPath);
                }
                return;
            }
            res.json({ success: true, message: 'File opened successfully' });
        });
    } catch (error) {
        console.error('[OPEN_LOCAL_ERROR]:', error);
        res.status(500).json({ success: false, error: 'Server error while opening file' });
    }
});

/**
 * Process Existing (folder or single file)
 */
router.post('/process-existing', async (req, res) => {
    try {
        const { filePath } = req.body;
        const { clientName, year, productName, productSize, projectName, keywords, folderId } = req.body;
        const normalizedPath = filePath.replace(/\\/g, '/');

        if (!fs.existsSync(normalizedPath)) {
            return res.status(404).json({ error: 'File not found', triedPath: normalizedPath });
        }

        const stats = fs.statSync(normalizedPath);

        if (stats.isDirectory()) {
            const result = await scanFolder(normalizedPath, {
                client: clientName,
                year,
                productName,
                productSize,
                project: projectName,
                keywords
            });
            processWorker();
            return res.json({ success: true, mode: 'bulk', count: result.addedFiles, addedFiles: result.addedFiles, batchId: result.batchId });
        }

        const fileName = path.basename(normalizedPath);
        const originalId = Date.now().toString() + '-' + Math.random().toString(36).substring(2, 7);

        let resolvedClient = clientName || '';
        if (!resolvedClient) {
            const detected = await detectClientFromFilename(fileName);
            if (detected) {
                resolvedClient = detected;
                console.log(`[AUTO_CLIENT] Detected "${detected}" from filename "${fileName}"`);
            } else {
                resolvedClient = 'Unknown';
            }
        }

        const jobId = await enqueueDocument(normalizedPath, {
            fileName,
            client: resolvedClient,
            year: year || '',
            productName: productName || '',
            productSize: productSize || '',
            project: projectName || 'Internal',
            keywords: keywords || '',
            originalId,
            folderId: folderId || null
        });

        res.json({ success: true, originalId, status: 'queued', jobId });
    } catch (err) {
        console.error('[DIRECT_INDEX_ERROR]:', err);
        res.status(500).json({ error: 'Direct indexing failed', details: err.message });
    }
});

router.post('/bulk-stats', async (req, res) => {
    try {
        if (!req.body.filePath) return res.json({ success: false, totalFiles: 0, counts: {} });
        const stats = await previewFolder(req.body.filePath);
        res.json({ success: true, ...stats });
    } catch (e) {
        res.json({ success: false, totalFiles: 0, counts: {}, error: e.message });
    }
});

router.get('/bulk-queue-status', async (req, res) => {
    try {
        const { client, project } = req.query;
        const summary = await getUploadStatusSummary({ client, project });
        res.json({ success: true, counts: summary.counts, failedFiles: summary.failedFiles });
    } catch (e) { res.status(500).json({ error: e.message }); }
});

router.get('/status', async (req, res) => {
    try {
        const processes = await listUploadStatuses({}, { limit: 200 });
        res.json({ success: true, processes });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

router.get('/batch-summary/:batchId', async (req, res) => {
    try {
        const summary = await getBatchSummary(req.params.batchId);
        res.json({ success: true, ...summary });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

router.get('/preview', (req, res) => {
    const { path: filePath } = req.query;
    if (!filePath) return res.status(400).json({ error: 'Path is required' });

    const normalizedPath = path.resolve(filePath.replace(/\\/g, '/'));

    // Path traversal guard — restrict to DATA_STORAGE_PATH when configured
    const ALLOWED_BASE = process.env.DATA_STORAGE_PATH ? path.resolve(process.env.DATA_STORAGE_PATH) : null;
    if (ALLOWED_BASE && !normalizedPath.startsWith(ALLOWED_BASE + path.sep) && normalizedPath !== ALLOWED_BASE) {
        return res.status(403).json({ error: 'Path not allowed' });
    }

    if (!fs.existsSync(normalizedPath)) {
        return res.status(404).json({ error: 'File not found on system' });
    }

    // Use the same streaming helper as /open-local so the same inline-disposition
    // and ngrok-bypass headers apply. This is what iframes/img tags hit for preview.
    streamFileForPreview(res, normalizedPath);
});

module.exports = router;
