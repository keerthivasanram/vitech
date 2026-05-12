'use strict';

const path = require('path');
const { setWorkerCallback, updateUploadProcessingStatus } = require('../services/queueService');
const { getFileType, processTextFile, processMetadataOnly } = require('../services/fileProcessor');

/**
 * Route a single queued job to the correct processing pipeline based on file type.
 *
 * TEXT  → full pipeline  (extract → chunk → embed → store in documents/chunks)
 * CAD   → metadata only  (store metadata in assets — no extraction or embedding)
 * IMAGE → metadata only  (store metadata in assets — no extraction or embedding)
 *
 * @param {string} jobId
 * @param {string} filePath
 * @param {object} metadata  { fileName, client, project, qn, tags, originalId, description }
 */
const processDocument = async (jobId, filePath, metadata) => {
  const fileName = metadata.fileName || path.basename(filePath);
  const fileType = getFileType(fileName);
  const reportProgress = async (progress, updates = {}) => {
    await updateUploadProcessingStatus(jobId, {
      fileId: metadata.originalId || jobId,
      fileName,
      filePath,
      client: metadata.client || 'Unknown',
      project: metadata.project || 'Internal',
      progress,
      status: 'processing',
      queueState: 'processing',
      ...updates
    });
  };

  console.log(`[WORKER] Job ${jobId}: "${fileName}" → ${fileType}`);

  switch (fileType) {
    case 'TEXT':
      return await processTextFile(filePath, metadata, reportProgress);

    case 'CAD':
    case 'IMAGE':
      return await processMetadataOnly(filePath, metadata, reportProgress);

    default:
      console.warn(`[WORKER_SKIP] "${fileName}": unsupported file type — no action taken.`);
      await reportProgress(100, { status: 'completed', queueState: 'completed', phase: 'skipped-unsupported' });
      return { status: 'skipped', reason: 'unsupported_type' };
  }
};

/**
 * Wire the in-memory queue service to call processDocument for each incoming job.
 * Must be called once at server startup.
 */
const startWorker = () => {
  console.log('[LOCAL_WORKER] Starting unified file processing worker...');
  setWorkerCallback(async (job) => processDocument(job.id, job.data.filePath, job.data.metadata));
};

// Legacy no-op — kept to avoid breaking existing import sites that call processWorker()
const processWorker = async () => { };

module.exports = { processWorker, startWorker, processDocument };
