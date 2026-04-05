const fs = require('fs');
const path = require('path');
const { getDb } = require('../db');
const { extractText } = require('../utils/documentExtractor');
const { chunkText } = require('../utils/textChunker');
const { getBulkEmbeddings } = require('../utils/embeddingClient');
const axios = require('axios');
const crypto = require('crypto');
const { parseDimensions } = require('../services/dimensionExtractor');
const { setWorkerCallback } = require('../services/queueService');

// Fast-fail cache: avoid redundant retries when Python is offline
let pythonServiceOnline = null; // null = unknown
let lastPythonCheck = 0;
const PYTHON_CHECK_TTL = 30000; // Re-check every 30 seconds

async function isPythonOnline() {
    const now = Date.now();
    if (pythonServiceOnline !== null && (now - lastPythonCheck) < PYTHON_CHECK_TTL) {
        return pythonServiceOnline;
    }
    try {
        const EMBEDDING_API_URL = process.env.EMBEDDING_API_URL || 'http://localhost:8000/embed';
        const healthUrl = EMBEDDING_API_URL.replace('/embed', '/health');
        await axios.get(healthUrl, { timeout: 2000 });
        pythonServiceOnline = true;
    } catch {
        pythonServiceOnline = false;
    }
    lastPythonCheck = Date.now();
    return pythonServiceOnline;
}

/**
 * In-memory Worker instance handling 'fileIngestionQueue' manually
 */
/**
 * Core document ingestion logic: Extraction -> Metadata -> Chunking -> Parallel Embedding
 */
  const processDocument = async (jobId, filePath, metadata) => {
  const { fileName, client, project, qn, tags } = metadata;
  const originalId = metadata.originalId || `${Date.now()}-${Math.random().toString(36).substr(2, 5)}`;
  
  console.log(`[INGEST] Processing ${fileName} (Job: ${jobId})`);
  const db = getDb();

  if (!fs.existsSync(filePath)) {
    throw new Error(`File not found at path: ${filePath}`);
  }

  const buffer = fs.readFileSync(filePath);
  const hash = crypto.createHash('sha256').update(buffer).digest('hex');

  const duplicate = await db.collection('documents').findOne({ name: fileName, file_hash: hash });
  let newDocId;
  let skipDocInsertion = false;

  if (duplicate) {
    // If we have the exact SAME filename AND SAME content, then check for chunks
    const chunkCount = await db.collection('chunks').countDocuments({ document_id: duplicate._id });
    if (chunkCount > 0) {
      console.log(`[INGEST] Skipping ${fileName}: Exact version (Name + Content) already exists with chunks.`);
      return { status: 'skipped', reason: 'duplicate' };
    }
    
    // If document entry exists but chunks are missing, we repopulate
    console.log(`[INGEST] Duplicate entry for ${fileName} found without chunks. Repopulating registry...`);
    newDocId = duplicate._id;
    skipDocInsertion = true;
  } else {
    // New file (New Name or New Hash), generate a high-precision ID
    newDocId = Number(`${Date.now()}${Math.floor(Math.random() * 1000)}`);
  }

  const { parseQueryIntent } = require('../utils/queryParser');
  const { extractKeywords } = require('../utils/keywordExtractor');

  const extractedText = await extractText(buffer, fileName);
  const metadataIntent = parseQueryIntent(extractedText) || {};
  
  const dimensions = parseDimensions(extractedText) || {};
  
  // Boolean flag: true if this document contains at least one parseable dimension
  const hasDimensions = !!(dimensions.L || dimensions.W || dimensions.H);
  console.log(`[DIM_DETECT] "${fileName}" → hasDimensions=${hasDimensions} (L=${dimensions.L||'null'}, W=${dimensions.W||'null'}, H=${dimensions.H||'null'})`);
  
  // Removed hard-throw requirement: Dimensions are sparse in industrial documents and not always mandatory.
  // if (!dimensions.L || !dimensions.W || !dimensions.H) {
  //   throw new Error("Invalid dimension format: Missing L, W, or H");
  // }

  const stats = fs.statSync(filePath);
  const fileSize = `${(stats.size / (1024 * 1024)).toFixed(2)} MB`;

  if (!skipDocInsertion) {
    await db.collection('documents').insertOne({
      _id: newDocId,
      id: newDocId,
      original_id: originalId,
      name: fileName,
      path: filePath,
      client: client || 'Bulk Ingest',
      project: project || 'Server Repository',
      qn: qn || 'AUTO',
      tags: tags || ['Bulk'],
      size: fileSize,
      status: 'Indexed',
      date: new Date(),
      extracted_text: extractedText,
      file_hash: hash,
      hasDimensions,   // top-level boolean for fast DB filtering
      ...dimensions,
      created_at: new Date()
    });
  }

  const metadataHeader = `[DOCUMENT: ${fileName} | CLIENT: ${client || 'Unknown'} | PROJECT: ${project || 'Unknown'}]`;
  const chunks = chunkText(extractedText, metadataHeader); // removed fixed size args

  // 1. Persist Chunks to MongoDB FIRST (fast, guarantees text search even if embeddings fail)
  if (chunks.length > 0) {
    try {
      const { PRODUCT_MAP, DOC_TYPES } = require('../utils/keywordConfig');
      
      const chunkDocs = chunks.map((text, index) => {
        const keywords = extractKeywords(text);
        const productCategory = metadataIntent.product || '';
        const companyMetadata = metadataIntent.company || client || '';
        const yearMetadata = metadataIntent.year || '';
        const docType = metadataIntent.docType || '';
        
        // Keyword Expansion for search_blob
        const productSynonyms = productCategory ? (PRODUCT_MAP[productCategory] || []) : [];
        const docTypeSynonyms = docType ? (DOC_TYPES[docType] || []) : [];
        
        // Comprehensive search blob for fuzzy OR matching
        const search_blob = [
            text, 
            productCategory, 
            ...productSynonyms, 
            companyMetadata, 
            yearMetadata, 
            docType, 
            ...docTypeSynonyms, 
            ...keywords
        ].join(' ').toLowerCase();

        return {
          document_id: newDocId,
          file_id: newDocId,
          id: `${newDocId}_${index}`,
          file_name: fileName,
          chunk_text: text,
          chunk_index: index,
          keywords: keywords,
          search_blob: search_blob,
          hasDimensions,   // boolean — allows DB-level dimension filtering without range queries
          metadata: {
            company: companyMetadata,
            product: productCategory,
            doc_type: docType,
            year: yearMetadata,
            project_no: qn && qn !== 'N/A' ? qn : (project || ''),
            type: metadataIntent.model || '',
            hasDimensions,  // also stored in metadata for scorer access
            dimensions: {
              length: dimensions.L ? dimensions.L / 1000 : null,
              width:  dimensions.W ? dimensions.W / 1000 : null,
              height: dimensions.H ? dimensions.H / 1000 : null
            }
          },
          created_at: new Date()
        };
      });
      await db.collection('chunks').insertMany(chunkDocs, { ordered: false });
      console.log(`[INGEST] ✓ Saved ${chunkDocs.length} chunks to MongoDB for ${fileName}`);
    } catch (dbErr) {
      if (dbErr.code !== 11000) { // Ignore duplicate key errors
        console.error(`[DB_CHUNK_ERROR] ${fileName}:`, dbErr.message);
      }
    }
  }

  // 2. Vector Embeddings — skip immediately if Python is offline (no wasted retries)
  let successfullyEmbedded = 0;
  const pythonOnline = await isPythonOnline();
  if (!pythonOnline) {
    console.warn(`[EMBED_SKIP] Python service offline — skipping vector embeddings for ${fileName}. Text search remains available.`);
  } else {
    const BATCH_EMBED_SIZE = 100;
    for (let i = 0; i < chunks.length; i += BATCH_EMBED_SIZE) {
      const batchChunks = chunks.slice(i, i + BATCH_EMBED_SIZE);
      try {
        await getBulkEmbeddings(batchChunks, fileName, i);
        successfullyEmbedded += batchChunks.length;
      } catch (bulkErr) {
        console.error(`[EMBED_ERROR] ${fileName} batch ${i}:`, bulkErr.message);
        pythonServiceOnline = false; // Mark offline to skip further batches
        lastPythonCheck = Date.now();
        break; // Don't retry remaining batches if one fails
      }
    }
  }

  console.log(`[INGEST_DONE] ${fileName}: ${chunks.length} chunks saved | ${successfullyEmbedded} embedded`);
  return { status: 'completed', chunkCount: chunks.length, embedded: successfullyEmbedded };
};

/**
 * In-memory Worker instance handling 'fileIngestionQueue' manually
 */
const startWorker = () => {
  console.log('[LOCAL_WORKER] Starting Multi-Core Parallel Process Worker...');

  const processJob = async (job) => {
    return await processDocument(job.id, job.data.filePath, job.data.metadata);
  };

  // Wire up the local memory queue to trigger this job function immediately as files arrive
  setWorkerCallback(processJob);
};

// If someone imports processWorker function directly just to not error
const processWorker = async () => { /* Logic handled autonomously by memory queue now */ };

module.exports = { processWorker, startWorker, processDocument };
