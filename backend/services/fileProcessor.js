'use strict';

const fs     = require('fs');
const path   = require('path');
const crypto = require('crypto');
const axios  = require('axios');

const { getDb }             = require('../db');
const { extractText }       = require('../utils/documentExtractor');
const { chunkText }         = require('../utils/textChunker');
const { getBulkEmbeddings } = require('../utils/embeddingClient');
const { parseDimensions }   = require('./dimensionExtractor');

// ─── File-type Classification ─────────────────────────────────────────────────

const TEXT_EXTENSIONS  = new Set(['.txt', '.pdf', '.docx', '.doc', '.xlsx', '.xls', '.csv', '.pptx', '.ppt']);
const CAD_EXTENSIONS   = new Set(['.dwg', '.dxf', '.step', '.stp', '.iges', '.igs', '.stl', '.obj']);
const IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.gif', '.bmp', '.webp', '.tiff', '.tif', '.svg']);

/**
 * Classify a file by its extension.
 *
 * @param  {string} fileName
 * @returns {'TEXT'|'CAD'|'IMAGE'|'UNKNOWN'}
 */
function getFileType(fileName) {
  const ext = path.extname(fileName).toLowerCase();
  if (TEXT_EXTENSIONS.has(ext))  return 'TEXT';
  if (CAD_EXTENSIONS.has(ext))   return 'CAD';
  if (IMAGE_EXTENSIONS.has(ext)) return 'IMAGE';
  return 'UNKNOWN';
}

// ─── Python Embedding-Service Health Check ────────────────────────────────────

let _pythonOnline    = null;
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
async function processTextFile(filePath, metadata) {
  const { fileName, client, project, qn, tags, originalId } = metadata;
  const db = getDb();

  const buffer = fs.readFileSync(filePath);
  const hash   = crypto.createHash('sha256').update(buffer).digest('hex');

  // Duplicate guard: same filename + same content hash
  const duplicate = await db.collection('documents').findOne({ name: fileName, file_hash: hash });
  let docId;
  let skipDocInsertion = false;

  if (duplicate) {
    const chunkCount = await db.collection('chunks').countDocuments({ document_id: duplicate._id });
    if (chunkCount > 0) {
      console.log(`[TEXT_SKIP] "${fileName}": exact duplicate with chunks already exists — skipping.`);
      return { status: 'skipped', reason: 'duplicate' };
    }
    console.log(`[TEXT_REPOPULATE] "${fileName}": duplicate record has no chunks — repopulating.`);
    docId              = duplicate._id;
    skipDocInsertion   = true;
  } else {
    docId = Number(`${Date.now()}${Math.floor(Math.random() * 1000)}`);
  }

  // Lazy-require utils that are only needed for text processing
  const { parseQueryIntent }        = require('../utils/queryParser');
  const { extractKeywords }         = require('../utils/keywordExtractor');
  const { PRODUCT_MAP, DOC_TYPES }  = require('../utils/keywordConfig');

  const extractedText  = await extractText(buffer, fileName);
  const metadataIntent = parseQueryIntent(extractedText) || {};
  const dimensions     = parseDimensions(extractedText)  || {};
  const hasDimensions  = !!(dimensions.L || dimensions.W || dimensions.H);

  const stats    = fs.statSync(filePath);
  const fileSize = `${(stats.size / (1024 * 1024)).toFixed(2)} MB`;

  // Persist parent document record
  if (!skipDocInsertion) {
    await db.collection('documents').insertOne({
      _id:            docId,
      id:             docId,
      original_id:    originalId,
      name:           fileName,
      path:           filePath,
      client:         client  || 'Unknown',
      project:        project || 'Internal',
      qn:             qn      || 'N/A',
      tags:           tags    || [],
      size:           fileSize,
      status:         'Indexed',
      date:           new Date(),
      extracted_text: extractedText,
      file_hash:      hash,
      hasDimensions,
      ...dimensions,
      created_at: new Date()
    });
  }

  // Chunk and persist
  const metadataHeader = `[DOCUMENT: ${fileName} | CLIENT: ${client || 'Unknown'} | PROJECT: ${project || 'Unknown'}]`;
  const chunks         = chunkText(extractedText, metadataHeader);

  if (chunks.length > 0) {
    try {
      const chunkDocs = chunks.map((text, index) => {
        const keywords        = extractKeywords(text);
        const productCategory = metadataIntent.product  || '';
        const companyMetadata = metadataIntent.company  || client || '';
        const yearMetadata    = metadataIntent.year     || '';
        const docType         = metadataIntent.docType  || '';

        const search_blob = [
          text,
          productCategory,
          ...(productCategory ? (PRODUCT_MAP[productCategory] || []) : []),
          companyMetadata,
          yearMetadata,
          docType,
          ...(docType ? (DOC_TYPES[docType] || []) : []),
          ...keywords
        ].join(' ').toLowerCase();

        return {
          document_id: docId,
          file_id:     docId,
          id:          `${docId}_${index}`,
          file_name:   fileName,
          chunk_text:  text,
          chunk_index: index,
          keywords,
          search_blob,
          hasDimensions,
          metadata: {
            company:    companyMetadata,
            product:    productCategory,
            doc_type:   docType,
            year:       yearMetadata,
            project_no: qn && qn !== 'N/A' ? qn : (project || ''),
            type:       metadataIntent.model || '',
            hasDimensions,
            dimensions: {
              length: dimensions.L || null,
              width:  dimensions.W || null,
              height: dimensions.H || null
            }
          },
          created_at: new Date()
        };
      });

      await db.collection('chunks').insertMany(chunkDocs, { ordered: false });
      console.log(`[TEXT_DONE] "${fileName}": ${chunkDocs.length} chunks saved to MongoDB.`);
    } catch (dbErr) {
      if (dbErr.code !== 11000) { // Ignore duplicate-key errors on re-runs
        console.error(`[TEXT_CHUNK_ERR] "${fileName}":`, dbErr.message);
      }
    }
  }

  // Vector embeddings — skip immediately if Python is offline
  let successfullyEmbedded = 0;
  if (await isPythonOnline()) {
    const BATCH = 100;
    for (let i = 0; i < chunks.length; i += BATCH) {
      const batch = chunks.slice(i, i + BATCH);
      try {
        await getBulkEmbeddings(batch, fileName, i);
        successfullyEmbedded += batch.length;
      } catch (embedErr) {
        console.error(`[EMBED_ERR] "${fileName}" batch ${i}:`, embedErr.message);
        _pythonOnline    = false; // Mark offline so remaining batches are skipped
        _lastPythonCheck = Date.now();
        break;
      }
    }
  } else {
    console.warn(`[EMBED_SKIP] Python service offline — text search still available for "${fileName}".`);
  }

  return { status: 'completed', chunkCount: chunks.length, embedded: successfullyEmbedded };
}

// ─── CAD / IMAGE Metadata-Only Processing ────────────────────────────────────

/**
 * Metadata-only pipeline for CAD (.dwg, .dxf) and IMAGE (.jpg, .jpeg, .png) files.
 * No text extraction, no chunking, no embeddings are performed.
 * A single record is written to the `assets` collection.
 *
 * @param  {string} filePath  Absolute path to the file on disk
 * @param  {object} metadata  { fileName, client, project, description, originalId }
 * @returns {Promise<{status:string, type?:string, reason?:string}>}
 */
async function processMetadataOnly(filePath, metadata) {
  const { fileName, client, project, description, originalId } = metadata;
  const db       = getDb();
  const fileType = getFileType(fileName); // 'CAD' or 'IMAGE'
  const stats    = fs.statSync(filePath);

  // Idempotency: skip if this exact file-upload has already been stored
  const existing = await db.collection('assets').findOne({ fileName, originalId });
  if (existing) {
    console.log(`[ASSET_SKIP] "${fileName}": already present in assets collection.`);
    return { status: 'skipped', reason: 'duplicate' };
  }

  await db.collection('assets').insertOne({
    fileName,
    filePath,
    type:       fileType,   // 'CAD' or 'IMAGE'
    originalId,
    metadata: {
      client:      client      || 'Unknown',
      project:     project     || 'Internal',
      description: description || '',
      size:        stats.size, // bytes
      uploadedAt:  new Date()
    },
    created_at: new Date()
  });

  console.log(`[ASSET_DONE] "${fileName}" (${fileType}): metadata stored in assets collection.`);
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
    const label    = file.metadata?.fileName || path.basename(file.filePath);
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
