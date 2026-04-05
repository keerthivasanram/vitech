require('dotenv').config();

const { getDb } = require('../db');

const memoryQueue = [];
const completedJobs = [];
const failedJobs = [];
const activeJobs = new Set();

const MAX_CONCURRENCY = 3; // 3 parallel docs \u2014 safe for CPU text extraction + MongoDB writes
let workerCallback = null;

const setWorkerCallback = (callback) => {
    workerCallback = callback;
    processNext();
};

const updateExternalStatus = async (job, status, error = null) => {
    try {
        const db = getDb();
        await db.collection('processing_queue').updateOne(
            { id: job.id },
            { 
                $set: { 
                    status,
                    error_message: error,
                    updated_at: Date.now()
                } 
            },
            { upsert: true }
        );
    } catch (e) {
        console.error('[QUEUE_SYNC_ERROR]', e.message);
    }
};

const processNext = async () => {
    if (!workerCallback || memoryQueue.length === 0) return;

    while (activeJobs.size < MAX_CONCURRENCY && memoryQueue.length > 0) {
        const job = memoryQueue.shift();
        activeJobs.add(job);

        console.log(`[QUEUE] START: Job ${job.id} (Concurrent: ${activeJobs.size}/${MAX_CONCURRENCY}) - ${job.data.metadata.fileName}`);
        updateExternalStatus(job, 'processing');

        (async () => {
            try {
                await workerCallback(job);
                console.log(`[QUEUE] SUCCESS: Job ${job.id}`);
                completedJobs.push({ 
                    ...job, 
                    finishedOn: Date.now() 
                });
                await updateExternalStatus(job, 'completed');
            } catch (err) {
                console.error(`[QUEUE_ERROR] Job ${job.id} failed:`, err.message);
                failedJobs.push({ 
                    ...job, 
                    failedReason: err.message, 
                    finishedOn: Date.now() 
                });
                await updateExternalStatus(job, 'failed', err.message);
            } finally {
                activeJobs.delete(job);
                processNext(); // Capacity freed, trigger next batch check
            }
        })();
    }
};

/**
 * Enqueue a new document for processing.
 * @param {string} filePath - Path to the file
 * @param {object} metadata - File metadata (client, project, name...)
 * @returns {Promise<string>} - Job ID
 */
const enqueueDocument = async (filePath, metadata) => {
    try {
        const id = Date.now().toString() + Math.random().toString(36).substr(2, 5);
        const job = { id, timestamp: Date.now(), data: { filePath, metadata } };
        
        memoryQueue.push(job);
        console.log(`[QUEUE] Enqueued RAM Job ID ${job.id} (Total Waiting: ${memoryQueue.length})`);
        
        await updateExternalStatus(job, 'pending');
        processNext();
        return id;
    } catch (error) {
        console.error('[QUEUE_ERROR] Failed to enqueue document', error);
        throw error;
    }
};

/**
 * Compatibility object for BullMQ usage in admin routes
 */
const fileIngestionQueue = {
    getJobCounts: async () => ({
        waiting: memoryQueue.length,
        active: activeJobs.size,
        completed: completedJobs.length,
        failed: failedJobs.length
    }),
    getJobs: async (types = [], start = 0, end = 50) => {
        let all = [];
        if (types.includes('active')) all.push(...activeJobs);
        if (types.includes('waiting')) all.push(...memoryQueue);
        if (types.includes('completed')) all.push(...completedJobs);
        if (types.includes('failed')) all.push(...failedJobs);
        
        // Sort by timestamp desc (newest first)
        return all.sort((a,b) => (b.finishedOn || b.timestamp) - (a.finishedOn || a.timestamp))
                  .slice(start, end);
    },
    clearFailedJobs: () => {
        failedJobs.length = 0; // Clear the array in place
    }
};

module.exports = {
    enqueueDocument,
    setWorkerCallback,
    fileIngestionQueue,
    // Dummy exports to ensure compatibility with older require statements
    connection: {}, 
    Worker: class {},
    QueueEvents: class {}
};
