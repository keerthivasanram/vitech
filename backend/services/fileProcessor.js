'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const axios = require('axios');
const { ObjectId } = require('mongodb');

const { getDb } = require('../db');

// Convert a hex string to ObjectId; null/invalid → null. Used so a file uploaded into
// a folder gets a real ObjectId folder_id (matches the folders collection), while
// files uploaded at project root remain unstamped.
function toFolderOid(v) {
    if (!v) return null;
    if (v instanceof ObjectId) return v;
    if (typeof v === 'string' && v.length === 24 && /^[0-9a-fA-F]{24}$/.test(v)) {
        try { return new ObjectId(v); } catch { return null; }
    }
    return null;
}
const { extractText } = require('../utils/documentExtractor');
const { chunkText } = require('../utils/textChunker');
const { getBulkEmbeddings, extractTables } = require('../utils/embeddingClient');
const { parseDimensions } = require('./dimensionExtractor');
const { extractDimensions } = require('./dimensionExtractor.v2');
const { extractFormulas } = require('../utils/formulaExtractor');
const { upsertUploadStatus } = require('./uploadStatusService');

// ─── Phase 2: Dim Index Builders ──────────────────────────────────────────────

/**
 * Build the flat `dim_index` map from a v2 dimensions[] array. Each role's
 * unique mm values are collected into an array, suitable for sparse indexed
 * range queries (`{'dim_index.height_mm': {$gte: A, $lte: B}}`).
 */
function buildDimIndex(dimensions) {
    const idx = {};
    for (const d of dimensions || []) {
        if (d.value_mm == null) continue;
        const field = `${d.role}_mm`;
        if (!idx[field]) idx[field] = [];
        // Deduplicate per role; preserve insertion order
        const rounded = Math.round(d.value_mm * 100) / 100;
        if (!idx[field].includes(rounded)) idx[field].push(rounded);
    }
    return idx;
}

/**
 * Build dim_signatures for text-form search backup. Includes:
 *   - mm form for each value:        "4000mm", "2900mm", "225mm"
 *   - role-tagged form:              "225mm dia", "2mm thk"
 *   - canonical triple if L+W+H:     "4000x4000x2900"
 */
function buildDimSignatures(dimensions_v2, legacyDims) {
    const sigs = new Set();
    for (const d of dimensions_v2 || []) {
        if (d.value_mm == null) continue;
        const mm = Math.round(d.value_mm);
        sigs.add(`${mm}mm`);
        // Role-tagged form for diameter/thickness/etc.
        if (d.role === 'diameter')    sigs.add(`${mm}mm dia`);
        if (d.role === 'thickness')   sigs.add(`${mm}mm thk`);
        if (d.role === 'depth')       sigs.add(`${mm}mm depth`);
        if (d.role === 'height')      sigs.add(`${mm}mm height`);
    }
    // Legacy triple
    if (legacyDims?.L && legacyDims?.W && legacyDims?.H) {
        const tri = [legacyDims.L, legacyDims.W, legacyDims.H].map(v => Math.round(v * 1000)).join('x');
        sigs.add(tri);
    }
    return [...sigs];
}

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
  const { fileName, client, year, productName, productSize, project, qn, keywords, originalId, folderId } = metadata;
  const folderOid = toFolderOid(folderId);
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
      ...(folderOid ? { folder_id: folderOid } : {}),
      created_at: new Date()
    });
  } else if (folderOid) {
    // Re-populating an existing duplicate — stamp folder_id if provided
    await db.collection('documents').updateOne({ _id: docId }, { $set: { folder_id: folderOid } });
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
        ...(folderOid ? { folder_id: folderOid } : {}),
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

        // Legacy dim extraction (kept for back-compat metadata.dimensions triple).
        const chunkDims = parseDimensions(text) || {};
        const chunkHasDims = !!(chunkDims.L || chunkDims.W || chunkDims.H);

        // v2 dim extraction — multi-dim with explicit roles. Populates dimensions[]
        // and dim_index for the new dimension-aware retrieval architecture (Phase 2).
        const v2 = extractDimensions(text, { source: 'inline', minConfidence: 0.55 });
        const dimensions_v2 = v2.dimensions;
        const dim_index = buildDimIndex(dimensions_v2);
        const hasAnyDim = chunkHasDims || dimensions_v2.length > 0;

        // Per-role highest-confidence pick from v2 — used to back-fill the legacy
        // metadata.dimensions.{length,width,height} triple. This makes single-axis-only
        // files (e.g. "Width: 5m" alone, no L/H present) visible to the legacy retrieval
        // path that filters on metadata.dimensions.width.
        const pickRoleM = (role) => {
            let best = null;
            for (const d of dimensions_v2) {
                if (d.role !== role) continue;
                if (!best || (d.confidence || 0) > (best.confidence || 0)) best = d;
            }
            return best ? best.value_m : null;
        };
        const v2_length = pickRoleM('length');
        const v2_width  = pickRoleM('width');
        const v2_height = pickRoleM('height');

        // Pre-computed normalized dimension signatures for hybrid text matching.
        // Now sourced from v2 so all roles (diameter, thickness, etc.) are signed too.
        const dimSignatures = buildDimSignatures(dimensions_v2, chunkDims);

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
          hasDimensions: hasAnyDim,
          dim_signatures: dimSignatures,
          // NEW (Phase 2) — array of dimensions with roles + flat indexed values
          dimensions: dimensions_v2,
          dim_index: dim_index,
          dim_extracted_version: 2,
          metadata: {
            company: companyMetadata,
            product: productCategory,
            doc_type: docType,
            year: yearMetadata,
            project_no: project || '',
            type: metadataIntent.model || '',
            hasDimensions: hasAnyDim,
            dimensions: {
              length: chunkDims.L || v2_length || null,
              width:  chunkDims.W || v2_width  || null,
              height: chunkDims.H || v2_height || null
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
  let embeddingStatus = 'skipped';   // 'completed' | 'partial' | 'failed' | 'skipped'
  let embeddingError = null;
  if (await isPythonOnline()) {
    embeddingStatus = 'completed';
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
        embeddingStatus = successfullyEmbedded > 0 ? 'partial' : 'failed';
        embeddingError = embedErr.message;
        break;
      }
    }
  } else {
    console.warn(`[EMBED_SKIP] Python service offline — text search still available for "${fileName}".`);
  }

  // Stamp embedding state on the chunks themselves so search can tell which docs are
  // truly indexed for semantic retrieval vs. text-only fallback. This is what fixes
  // the "completed but no vector match" silent failure.
  try {
    if (chunks.length > 0) {
      await db.collection('chunks').updateMany(
        { document_id: docId },
        { $set: {
            embedding_status: embeddingStatus,
            embedded_count: successfullyEmbedded,
            embedded_total: chunks.length
        }}
      );
    }
  } catch (markErr) {
    console.warn(`[EMBED_MARK_ERR] "${fileName}":`, markErr.message);
  }

  // Write final structured data into the `files` collection
  if (originalId) {
    await upsertUploadStatus(originalId, {
      status: 'completed',
      phase: embeddingStatus === 'completed' ? 'completed'
           : embeddingStatus === 'partial'   ? 'completed (text + partial vectors)'
           : embeddingStatus === 'failed'    ? 'completed (text-only — embeddings failed)'
           :                                    'completed (text-only — embedder offline)',
      progress: 100,
      fileName,
      filePath,
      client,
      project,
      year,
      productName,
      productSize,
      keywords,
      folder_id: folderOid,
      error: embeddingError,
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
  const { fileName, client, year, productName, productSize, project, keywords, description, originalId, folderId } = metadata;
  const folderOid = toFolderOid(folderId);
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
    ...(folderOid ? { folder_id: folderOid } : {}),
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
        ...(folderOid ? { folder_id: folderOid } : {}),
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
      folder_id: folderOid,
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
