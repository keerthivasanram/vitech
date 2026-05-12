'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const axios = require('axios');

const { getDb } = require('../db');
const { extractText } = require('../utils/documentExtractor');
const { chunkText } = require('../utils/textChunker');
const { getBulkEmbeddings, extractTables } = require('../utils/embeddingClient');
const { parseDimensions } = require('./dimensionExtractor');
const { extractFormulas } = require('../utils/formulaExtractor');
const { upsertUploadStatus } = require('./uploadStatusService');

// ─── File-type Classification ─────────────────────────────────────────────────

const TEXT_EXTENSIONS = new Set(['.txt', '.pdf', '.docx', '.doc', '.xlsx', '.xls', '.csv', '.pptx', '.ppt']);
const CAD_EXTENSIONS = new Set(['.dwg', '.dxf', '.step', '.stp', '.iges', '.igs', '.stl', '.obj', '.sldprt', '.sldasm', '.slddrw', '.prt', '.asm', '.ipt', '.iam', '.catpart', '.catproduct', '.3ds', '.sat', '.fbx', '.dae']);
const IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.gif', '.bmp', '.webp', '.tiff', '.tif', '.svg']);

/**
 * Classify a file by its extension.
 *
 * @param  {string} fileName
 * @returns {'TEXT'|'CAD'|'IMAGE'|'UNKNOWN'}
 */
function getFileType(fileName) {
  const ext = path.extname(fileName).toLowerCase();
  if (TEXT_EXTENSIONS.has(ext)) return 'TEXT';
  if (CAD_EXTENSIONS.has(ext)) return 'CAD';
  if (IMAGE_EXTENSIONS.has(ext)) return 'IMAGE';
  return 'UNKNOWN';
}

// ─── Python Embedding-Service Health Check ────────────────────────────────────

let _pythonOnline = null;
let _lastPythonCheck = 0;
const PYTHON_CHECK_TTL = 30_000; // ms

async function isPythonOnline() {
  const now = Date.now();
  if (_pythonOnline !== null && (now - _lastPythonCheck) < PYTHON_CHECK_TTL) {
    return _pythonOnline;
  }
  try {
    const base = (process.env.EMBEDDING_API_URL || 'http://localhost:8000/embed').replace('/embed', '');
    await axios.get(`${base}/health`, { timeout: 2000 });
    _pythonOnline = true;
  } catch {
    _pythonOnline = false;
  }
  _lastPythonCheck = Date.now();
  return _pythonOnline;
}

// ─── TEXT Processing ──────────────────────────────────────────────────────────

/**
 * Full pipeline for TEXT files:
 *   extract text → parse metadata/dimensions → chunk → persist to `documents` + `chunks` → embed
 *
 * @param  {string} filePath  Absolute path to the file on disk
 * @param  {object} metadata  { fileName, client, project, qn, tags, originalId }
 * @returns {Promise<{status:string, chunkCount?:number, embedded?:number, reason?:string}>}
 */
async function processTextFile(filePath, metadata, progressCallback = async () => { }) {
  const { fileName, client, year, productName, productSize, project, qn, keywords, originalId } = metadata;
  const db = getDb();

  await progressCallback(10, { phase: 'reading-file' });

  const buffer = fs.readFileSync(filePath);
  const hash = crypto.createHash('sha256').update(buffer).digest('hex');

  // Duplicate guard: same filename + same content hash
  const duplicate = await db.collection('documents').findOne({ name: fileName, file_hash: hash });
  let docId;
  let skipDocInsertion = false;

  if (duplicate) {
    const chunkCount = await db.collection('chunks').countDocuments({ document_id: duplicate._id });
    if (chunkCount > 0) {
      console.log(`[TEXT_SKIP] "${fileName}": exact duplicate with chunks already exists — skipping.`);
      await progressCallback(100, { status: 'completed', queueState: 'completed', phase: 'duplicate-skip' });
      return { status: 'skipped', reason: 'duplicate' };
    }
    console.log(`[TEXT_REPOPULATE] "${fileName}": duplicate record has no chunks — repopulating.`);
    docId = duplicate._id;
    skipDocInsertion = true;
  } else {
    docId = Number(`${Date.now()}${Math.floor(Math.random() * 1000)}`);
  }

  // Lazy-require utils that are only needed for text processing
  const { parseQueryIntent } = require('../utils/queryParser');
  const { extractKeywords } = require('../utils/keywordExtractor');
  const { PRODUCT_MAP, DOC_TYPES } = require('../utils/keywordConfig');
  const { getConfig } = require('../utils/config');
  const config = await getConfig();
  const chunkSize = parseInt(config.chunk_size) || 2000;

  await progressCallback(25, { phase: 'extracting-text' });
  const [extractedText, structuredRows] = await Promise.all([
    extractText(buffer, fileName),
    extractTables(filePath).catch(() => [])
  ]);
  const metadataIntent = parseQueryIntent(extractedText) || {};
  const rawDimensions = parseDimensions(extractedText) || {};
  const hasDimensions = !!(rawDimensions.L || rawDimensions.W || rawDimensions.H);

  // Build structured arrays for the files collection
  const dimensionsArray = hasDimensions
    ? [{ raw: rawDimensions.matchString || '', L: rawDimensions.L || null, W: rawDimensions.W || null, H: rawDimensions.H || null }]
    : [];
  const formulas = extractFormulas(extractedText);
  const allKeywords = extractKeywords(extractedText);


  // Alias for legacy references
  const dimensions = rawDimensions;

  const stats = fs.statSync(filePath);
  const fileSize = `${(stats.size / (1024 * 1024)).toFixed(2)} MB`;

  // Persist parent document record
  if (!skipDocInsertion) {
    await db.collection('documents').insertOne({
      _id: docId,
      id: docId,
      original_id: originalId,
      name: fileName,
      path: filePath,
      client: client || 'Unknown',
      project: project || 'Internal',
      year: year || '',
      productName: productName || '',
      productSize: productSize || '',
      keywords: keywords || '',
      size: fileSize,
      status: 'Indexed',
      date: new Date(),
      extracted_text: extractedText,
      file_hash: hash,
      hasDimensions,
      dimensions: dimensionsArray,
      formulas,
      keywords_extracted: allKeywords, // rename to avoid conflict with user keywords
      ...rawDimensions,
      created_at: new Date()
    });
  }

  // Write to dedicated doc_metadata collection
  await db.collection('doc_metadata').updateOne(
    { originalId: originalId || fileName },
    {
      $set: {
        originalId: originalId || fileName,
        fileName,
        clientName: client || 'Unknown',
        year: year || '',
        productName: productName || '',
        productSize: productSize || '',
        projectName: project || 'Internal',
        keywords: keywords ? (typeof keywords === 'string' ? keywords.split(/[\s,]+/).filter(Boolean) : keywords) : [],
        rawKeywords: keywords || '',
        type: 'TEXT',
        updatedAt: new Date()
      }
    },
    { upsert: true }
  );
  await progressCallback(45, { phase: 'document-stored' });

  // Chunk and persist
  const metadataHeader = `[DOCUMENT: ${fileName} | CLIENT: ${client || 'Unknown'} | PROJECT: ${project || 'Unknown'}]`;
  const chunks = chunkText(extractedText, metadataHeader, chunkSize);

  if (chunks.length > 0) {
    try {
      const chunkDocs = chunks.map((text, index) => {
        const keywords = extractKeywords(text);
        const productCategory = metadataIntent.product || productName || '';
        const companyMetadata = metadataIntent.company || client || '';
        const yearMetadata = metadataIntent.year || year || '';
        const docType = metadataIntent.docType || '';

        const userKeywords = metadata.keywords
          ? (typeof metadata.keywords === 'string'
            ? metadata.keywords.split(/[\s,]+/)
            : metadata.keywords).filter(Boolean)
          : [];

        const search_blob = [
          text,
          productCategory,
          ...(productCategory ? (PRODUCT_MAP[productCategory] || []) : []),
          companyMetadata,
          yearMetadata,
          productSize || '',
          docType,
          ...(docType ? (DOC_TYPES[docType] || []) : []),
          ...keywords,
          ...userKeywords
        ].join(' ').toLowerCase();

        // Extract dimensions from THIS chunk's text specifically.
        // Critical: do NOT use document-level dimensions here — they would be
        // wrong for every chunk that doesn't contain the dimension string.
        const chunkDims = parseDimensions(text) || {};
        const chunkHasDims = !!(chunkDims.L || chunkDims.W || chunkDims.H);

        // Pre-computed normalized dimension signatures for hybrid text matching.
        // Stored in mm integers so search can find "1500mm" even if user typed "1.5m".
        const dimSignatures = [];
        if (chunkDims.L) dimSignatures.push(`${Math.round(chunkDims.L * 1000)}mm`);
        if (chunkDims.W) dimSignatures.push(`${Math.round(chunkDims.W * 1000)}mm`);
        if (chunkDims.H) dimSignatures.push(`${Math.round(chunkDims.H * 1000)}mm`);
        if (dimSignatures.length > 1) dimSignatures.push([...dimSignatures].join('x'));

        return {
          document_id: docId,
          file_id: docId,
          id: `${docId}_${index}`,
          file_name: fileName,
          chunk_text: text,
          chunk_index: index,
          keywords,
          user_keywords: userKeywords,
          search_blob: [search_blob, ...dimSignatures].join(' '),
          hasDimensions: chunkHasDims,
          dim_signatures: dimSignatures,
          metadata: {
            company: companyMetadata,
            product: productCategory,
            doc_type: docType,
            year: yearMetadata,
            project_no: project || '',
            type: metadataIntent.model || '',
            hasDimensions: chunkHasDims,
            dimensions: {
              length: chunkDims.L || null,
              width: chunkDims.W || null,
              height: chunkDims.H || null
            }
          },
          ...(index === 0 && structuredRows.length > 0 ? { structured_rows: structuredRows } : {}),
          created_at: new Date()
        };
      });

      const CHUNK_BATCH = 500;
      for (let i = 0; i < chunkDocs.length; i += CHUNK_BATCH) {
        await db.collection('chunks').insertMany(chunkDocs.slice(i, i + CHUNK_BATCH), { ordered: false });
      }
      console.log(`[TEXT_DONE] "${fileName}": ${chunkDocs.length} chunks saved to MongoDB.`);

      // Free extracted_text from the documents record — all content is preserved in chunks.chunk_text.
      // This removes the largest field (~2–8 KB per doc) that was only needed during chunking.
      await db.collection('documents').updateOne({ _id: docId }, { $unset: { extracted_text: '' } });

    } catch (dbErr) {
      if (dbErr.code !== 11000) { // Ignore duplicate-key errors on re-runs
        console.error(`[TEXT_CHUNK_ERR] "${fileName}":`, dbErr.message);
      }
    }
  }
  await progressCallback(70, { phase: 'chunks-stored' });

  // Vector embeddings — skip immediately if Python is offline
  let successfullyEmbedded = 0;
  if (await isPythonOnline()) {
    const BATCH = parseInt(config.batch_size) || 10;
    for (let i = 0; i < chunks.length; i += BATCH) {
      const batch = chunks.slice(i, i + BATCH);
      try {
        await getBulkEmbeddings(batch, fileName, i);
        successfullyEmbedded += batch.length;
        const embeddedRatio = chunks.length > 0 ? Math.min(1, successfullyEmbedded / chunks.length) : 1;
        await progressCallback(70 + Math.round(25 * embeddedRatio), { phase: 'embedding' });
      } catch (embedErr) {
        console.error(`[EMBED_ERR] "${fileName}" batch ${i}:`, embedErr.message);
        _pythonOnline = false; // Mark offline so remaining batches are skipped
        _lastPythonCheck = Date.now();
        break;
      }
    }
  } else {
    console.warn(`[EMBED_SKIP] Python service offline — text search still available for "${fileName}".`);
  }

  // Write final structured data into the `files` collection
  if (originalId) {
    await upsertUploadStatus(originalId, {
      status: 'completed',
      phase: 'completed',
      progress: 100,
      fileName,
      filePath,
      client,
      project,
      year,
      productName,
      productSize,
      keywords,
      extracted_text: extractedText.slice(0, 2000), // short preview only — full text lives in chunks
      dimensions: dimensionsArray,
      formulas,
      keywords_extracted: allKeywords
    });
  }

  await progressCallback(100, { status: 'completed', queueState: 'completed', phase: 'completed' });

  return { status: 'completed', chunkCount: chunks.length, embedded: successfullyEmbedded };
}

// ─── CAD / IMAGE Metadata-Only Processing ────────────────────────────────────

/**
 * Metadata-only pipeline for CAD (.dwg, .dxf, .sldprt, etc.) and IMAGE (.jpg, .jpeg, .png) files.
 * No text extraction, no chunking, no embeddings are performed.
 * A single record is written to the `assets` collection.
 *
 * @param  {string} filePath  Absolute path to the file on disk
 * @param  {object} metadata  { fileName, client, project, description, originalId }
 * @returns {Promise<{status:string, type?:string, reason?:string}>}
 */
async function processMetadataOnly(filePath, metadata, progressCallback = async () => { }) {
  const { fileName, client, year, productName, productSize, project, keywords, description, originalId } = metadata;
  const db = getDb();
  const fileType = getFileType(fileName); // 'CAD' or 'IMAGE'
  const stats = fs.statSync(filePath);

  await progressCallback(20, { phase: 'reading-metadata' });

  // Idempotency: skip if this exact file-upload has already been stored
  const existing = await db.collection('assets').findOne({ fileName, originalId });
  if (existing) {
    console.log(`[ASSET_SKIP] "${fileName}": already present in assets collection.`);
    await progressCallback(100, { status: 'completed', queueState: 'completed', phase: 'duplicate-skip' });
    return { status: 'skipped', reason: 'duplicate' };
  }

  await progressCallback(65, { phase: 'storing-asset' });

  const keywordsArray = keywords
    ? (typeof keywords === 'string'
      ? keywords.split(/[\s,]+/)
      : keywords).filter(Boolean)
    : [];

  const assetDoc = {
    fileName,
    filePath,
    type: fileType,   // 'CAD' or 'IMAGE'
    originalId,
    metadata: {
      client: client || 'Unknown',
      project: project || 'Internal',
      year: year || '',
      productName: productName || '',
      productSize: productSize || '',
      keywords: keywordsArray,
      description: description || '',
      size: stats.size, // bytes
      uploadedAt: new Date()
    },
    search_blob: [
      fileName,
      client || '',
      project || '',
      year || '',
      productName || '',
      productSize || '',
      description || '',
      ...keywordsArray
    ].join(' ').toLowerCase(),
    created_at: new Date()
  };

  await db.collection('assets').insertOne(assetDoc);

  // Write to dedicated doc_metadata collection
  await db.collection('doc_metadata').updateOne(
    { originalId: originalId || fileName },
    {
      $set: {
        originalId: originalId || fileName,
        fileName,
        clientName: client || 'Unknown',
        year: year || '',
        productName: productName || '',
        productSize: productSize || '',
        projectName: project || 'Internal',
        keywords: keywords ? (typeof keywords === 'string' ? keywords.split(/[\s,]+/).filter(Boolean) : keywords) : [],
        rawKeywords: keywords || '',
        type: fileType,
        updatedAt: new Date()
      }
    },
    { upsert: true }
  );

  // Write metadata-only record into unified `files` collection
  if (originalId) {
    await upsertUploadStatus(originalId, {
      status: 'completed',
      phase: 'completed',
      progress: 100,
      fileName,
      filePath,
      client,
      project,
      year,
      productName,
      productSize,
      keywords,
      // No text extraction for images/CAD — metadata only
      extracted_text: null,
      dimensions: [],
      formulas: [],
      keywords_extracted: []
    });
  }

  console.log(`[ASSET_DONE] "${fileName}" (${fileType}): metadata stored in assets + files collections.`);
  await progressCallback(100, { status: 'completed', queueState: 'completed', phase: 'completed' });
  return { status: 'completed', type: fileType };
}

// ─── Unified Sequential Pipeline ─────────────────────────────────────────────

/**
 * Process an array of files sequentially.
 * A failure in one file is caught and logged — the loop always continues.
 *
 * Expected shape of each entry:
 *   {
 *     filePath: string,
 *     metadata: { fileName, client, project, description, qn, tags, originalId }
 *   }
 *
 * Processing rules:
 *   TEXT  → processTextFile  (extract → chunk → embed → store in documents/chunks)
 *   CAD   → processMetadataOnly (store metadata in assets)
 *   IMAGE → processMetadataOnly (store metadata in assets)
 *
 * @param  {Array<{filePath:string, metadata:object}>} files
 * @returns {Promise<Array<{file:string, fileType:string, status:string, ...}>>}
 */
async function processFiles(files) {
  const results = [];

  for (const file of files) {
    const label = file.metadata?.fileName || path.basename(file.filePath);
    const fileType = getFileType(label);

    console.log(`[PIPELINE] "${label}" → type: ${fileType}`);

    try {
      let result;

      if (fileType === 'TEXT') {
        result = await processTextFile(file.filePath, file.metadata);
      } else if (fileType === 'CAD' || fileType === 'IMAGE') {
        result = await processMetadataOnly(file.filePath, file.metadata);
      } else {
        console.warn(`[PIPELINE_SKIP] "${label}": unrecognised extension — skipping.`);
        result = { status: 'skipped', reason: 'unsupported_type' };
      }

      results.push({ file: label, fileType, ...result });
    } catch (err) {
      // Always continue — one file's failure must not stop the pipeline
      console.error(`[PIPELINE_ERR] "${label}": ${err.message}`);
      results.push({ file: label, fileType, status: 'failed', error: err.message });
    }
  }

  return results;
}

module.exports = { getFileType, processTextFile, processMetadataOnly, processFiles };
