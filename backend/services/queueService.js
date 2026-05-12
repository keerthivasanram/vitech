require('dotenv').config();

const { upsertUploadStatus, listUploadStatuses, bulkInsertPending } = require('./uploadStatusService');
const { logActivity } = require('../utils/logger');

const memoryQueue = [];
const completedJobs = [];
const failedJobs = [];
const activeJobs = new Set();

const MAX_CONCURRENCY = 8; // parallel docs — increased for large batch throughput
let workerCallback = null;

const setWorkerCallback = (callback) => {
    workerCallback = callback;
    processNext();
};

/**
 * Sync job state to `files` collection via uploadStatusService.
 * logs every transition to the in-memory admin logger.
 */
const updateExternalStatus = async (job, updates = {}) => {
    try {
        const metadata = job.data?.metadata || {};
        await upsertUploadStatus(job.id, {
            fileId:   metadata.originalId || job.id,
            fileName: metadata.fileName,
            filePath: job.data?.filePath,
            client:      metadata.client  || 'Unknown',
            project:     metadata.project || 'Internal',
            year:        metadata.year || '',
            productName: metadata.productName || '',
            productSize: metadata.productSize || '',
            keywords:    metadata.keywords || '',
            batchId:     metadata.batchId  || null,
            ...updates
        });
    } catch (e) {
        console.error('[QUEUE_SYNC_ERROR]', e.message);
    }
};

const processNext = async () => {
    if (!workerCallback || memoryQueue.length === 0) return;

    while (activeJobs.size < MAX_CONCURRENCY && memoryQueue.length > 0) {
        const job = memoryQueue.shift();
        activeJobs.add(job);

        const fileName = job.data?.metadata?.fileName || job.id;
        console.log(`[QUEUE] START: Job ${job.id} (Active: ${activeJobs.size}/${MAX_CONCURRENCY}) — ${fileName}`);
        logActivity('Queue', `Processing started: ${fileName}`, 'info');

        await updateExternalStatus(job, {
            status: 'processing',
            progress: 5,
            phase: 'starting',
            error: null
        });

        (async () => {
            try {
                await workerCallback(job);

                console.log(`[QUEUE] SUCCESS: Job ${job.id} — ${fileName}`);
                logActivity('Queue', `Completed: ${fileName}`, 'success');

                completedJobs.push({ ...job, finishedOn: Date.now() });

                // Final status update (structured data already written by fileProcessor)
                await updateExternalStatus(job, {
                    status: 'completed',
                    progress: 100,
                    phase: 'completed',
                    error: null
                });

            } catch (err) {
                console.error(`[QUEUE_ERROR] Job ${job.id} failed — ${fileName}:`, err.message);
                logActivity('Queue', `Failed: ${fileName} — ${err.message}`, 'error');

                failedJobs.push({ ...job, failedReason: err.message, finishedOn: Date.now() });

                await updateExternalStatus(job, {
                    status: 'failed',
                    progress: 100,
                    phase: 'failed',
                    error: err.message
                });

            } finally {
                activeJobs.delete(job);
                processNext(); // Capacity freed — trigger next batch
            }
        })();
    }
};

/**
 * Enqueue a new document for processing.
 * Immediately writes status = 'pending' to the `files` collection so the
 * record is visible in the UI before processing begins.
 *
 * @param {string} filePath  - Absolute path to the file on disk
 * @param {object} metadata  - { fileName, client, project, qn, tags, originalId, description }
 * @returns {Promise<string>} - Job ID (same as originalId when available)
 */
const enqueueDocument = async (filePath, metadata) => {
    try {
        const id = metadata.originalId || (Date.now().toString() + Math.random().toString(36).substr(2, 5));
        metadata.originalId = id; // FIX: Ensure originalId is explicitly set
        const job = { id, timestamp: Date.now(), data: { filePath, metadata } };

        memoryQueue.push(job);

        const fileName = metadata.fileName || require('path').basename(filePath);
        console.log(`[QUEUE] Enqueued Job ${id} (Pending: ${memoryQueue.length}) — ${fileName}`);
        logActivity('Upload', `Queued for processing: ${fileName}`, 'info');

        // Write 'pending' record immediately — visible in /api/files before processing starts
        await upsertUploadStatus(id, {
            fileId:   metadata.originalId || id,
            fileName: metadata.fileName,
            filePath,
            client:      metadata.client  || 'Unknown',
            project:     metadata.project || 'Internal',
            year:        metadata.year || '',
            productName: metadata.productName || '',
            productSize: metadata.productSize || '',
            keywords:    metadata.keywords || '',
            batchId:     metadata.batchId  || null,
            status:      'pending',
            progress:    0,
            phase:       'queued',
            error:       null
        });

        processNext();
        return id;
    } catch (error) {
        console.error('[QUEUE_ERROR] Failed to enqueue document:', error);
        throw error;
    }
};

/**
 * Enqueue many files at once — single MongoDB insertMany instead of N upserts.
 * Used by folderScanner for large batch (up to 20k file) ingestion.
 *
 * @param {Array<{filePath, metadata}>} files
 * @param {string} batchId
 * @returns {Promise<string[]>} array of job IDs
 */
const bulkEnqueue = async (files, batchId) => {
    if (!files || files.length === 0) return [];

    const jobs = files.map(({ filePath, metadata }) => {
        const id = Date.now().toString(36) + Math.random().toString(36).substr(2, 6);
        metadata.originalId = id;
        if (batchId) metadata.batchId = batchId;
        return { id, timestamp: Date.now(), data: { filePath, metadata } };
    });

    // One insertMany to MongoDB instead of N individual upserts
    await bulkInsertPending(jobs);

    // Push all jobs to in-memory queue in one operation
    memoryQueue.push(...jobs);

    jobs.forEach(j => logActivity('Upload', `Queued for processing: ${j.data.metadata.fileName || j.id}`, 'info'));
    console.log(`[QUEUE] Bulk-enqueued ${jobs.length} jobs (batchId: ${batchId || 'none'})`);

    processNext();
    return jobs.map(j => j.id);
};

// ─── BullMQ compatibility shim (used by admin routes) ────────────────────────

const fileIngestionQueue = {
    getJobCounts: async () => ({
        waiting:   memoryQueue.length,
        active:    activeJobs.size,
        completed: completedJobs.length,
        failed:    failedJobs.length
    }),
    getJobs: async (types = [], start = 0, end = 50) => {
        let all = [];
        if (types.includes('active'))    all.push(...activeJobs);
        if (types.includes('waiting'))   all.push(...memoryQueue);
        if (types.includes('completed')) all.push(...completedJobs);
        if (types.includes('failed'))    all.push(...failedJobs);

        return all
            .sort((a, b) => (b.finishedOn || b.timestamp) - (a.finishedOn || a.timestamp))
            .slice(start, end);
    },
    clearFailedJobs: () => {
        failedJobs.length = 0;
    }
};

const updateUploadProcessingStatus = async (jobId, updates = {}) => {
    await upsertUploadStatus(jobId, updates);
};

const getPersistedUploadStatuses = async (filter = {}, options = {}) => {
    return listUploadStatuses(filter, options);
};

const clearQueueSystem = () => {
    memoryQueue.length = 0;
    completedJobs.length = 0;
    failedJobs.length = 0;
    activeJobs.clear();
    console.log('[QUEUE] System purged (all in-memory queues cleared)');
};

module.exports = {
    enqueueDocument,
    bulkEnqueue,
    setWorkerCallback,
    fileIngestionQueue,
    updateUploadProcessingStatus,
    getPersistedUploadStatuses,
    clearQueueSystem,
    // Dummy stubs for legacy imports
    connection:   {},
    Worker:       class {},
    QueueEvents:  class {}
};
