'use strict';

/**
 * Rebuilds the search_blob field for all assets and chunks using the latest
 * metadata (client, project, productName, keywords, etc.).
 *
 * Only documents where the blob has actually changed are updated — safe to
 * run on every server startup.
 *
 * @param {import('mongodb').Db} db - existing MongoDB connection
 */
async function rebuildSearchBlobs(db) {
    // ── Assets ────────────────────────────────────────────────────────────────
    const assets = await db.collection('assets').find({}).toArray();
    let assetUpdated = 0;

    for (const asset of assets) {
        const meta = asset.metadata || {};
        const keywordsArray = Array.isArray(meta.keywords) ? meta.keywords : [];

        const newBlob = [
            asset.fileName      || '',
            meta.client         || '',
            meta.project        || '',
            meta.year           || '',
            meta.productName    || '',
            meta.productSize    || '',
            meta.description    || '',
            ...keywordsArray
        ].join(' ').toLowerCase().trim();

        if (asset.search_blob !== newBlob) {
            await db.collection('assets').updateOne(
                { _id: asset._id },
                { $set: { search_blob: newBlob } }
            );
            assetUpdated++;
        }
    }
    console.log(`[BLOB_REBUILD] Assets: ${assetUpdated}/${assets.length} updated`);

    // ── Build doc_metadata lookup ─────────────────────────────────────────────
    const metaDocs = await db.collection('doc_metadata').find({}).toArray();
    const metaMap = new Map();
    for (const m of metaDocs) {
        if (m.originalId) metaMap.set(String(m.originalId), m);
        if (m.fileName)   metaMap.set(m.fileName, m);
    }

    // ── Chunks ────────────────────────────────────────────────────────────────
    const chunks = await db.collection('chunks').find({}).toArray();
    let chunkUpdated = 0;

    for (const chunk of chunks) {
        const chunkMeta = chunk.metadata || {};
        const docId     = String(chunk.document_id || chunk.file_id || '');
        const richMeta  = metaMap.get(docId) || metaMap.get(chunk.file_name) || {};

        const userKeywordsRaw = richMeta.rawKeywords || '';
        const userKeywordsArr = Array.isArray(richMeta.keywords) ? richMeta.keywords : [];

        const newBlob = [
            chunk.chunk_text               || '',
            chunkMeta.product              || richMeta.productName  || '',
            chunkMeta.company              || richMeta.clientName   || '',
            chunkMeta.year                 || richMeta.year         || '',
            chunkMeta.project_no           || richMeta.projectName  || '',
            richMeta.productSize           || '',
            chunk.file_name               || '',
            userKeywordsRaw,
            ...userKeywordsArr,
            ...(Array.isArray(chunk.keywords)       ? chunk.keywords       : []),
            ...(Array.isArray(chunk.dim_signatures) ? chunk.dim_signatures : [])
        ].join(' ').toLowerCase().trim();

        if (chunk.search_blob !== newBlob) {
            await db.collection('chunks').updateOne(
                { _id: chunk._id },
                { $set: { search_blob: newBlob } }
            );
            chunkUpdated++;
        }
    }
    console.log(`[BLOB_REBUILD] Chunks: ${chunkUpdated}/${chunks.length} updated`);
}

module.exports = { rebuildSearchBlobs };
