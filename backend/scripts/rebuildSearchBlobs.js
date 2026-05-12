/**
 * rebuildSearchBlobs.js
 * 
 * One-time migration script that rebuilds the `search_blob` field for ALL
 * existing assets and chunks so they contain every metadata field the user
 * fills in during upload (client, year, productName, productSize, project,
 * keywords, description, filename).
 *
 * Run once: node scripts/rebuildSearchBlobs.js
 */

require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const { MongoClient } = require('mongodb');

const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/technical_search_db';

async function run() {
    const mongoClient = new MongoClient(MONGO_URI);
    await mongoClient.connect();
    const db = mongoClient.db();

    // ── 1. ASSETS ──────────────────────────────────────────────────────────────
    console.log('\n[STEP 1] Rebuilding search_blob for ASSETS collection...');
    const assets = await db.collection('assets').find({}).toArray();
    let assetUpdated = 0;

    for (const asset of assets) {
        const meta = asset.metadata || {};
        const keywordsArray = Array.isArray(meta.keywords) ? meta.keywords : [];

        const newBlob = [
            asset.fileName || '',
            meta.client || '',
            meta.project || '',
            meta.year || '',
            meta.productName || '',
            meta.productSize || '',
            meta.description || '',
            ...keywordsArray
        ].join(' ').toLowerCase().trim();

        if (asset.search_blob !== newBlob) {
            await db.collection('assets').updateOne(
                { _id: asset._id },
                { $set: { search_blob: newBlob } }
            );
            assetUpdated++;
            console.log(`  [ASSET] Updated: ${asset.fileName}`);
        }
    }
    console.log(`[STEP 1 DONE] ${assetUpdated}/${assets.length} assets updated.`);

    // ── 2. CHUNKS ──────────────────────────────────────────────────────────────
    // For chunks, we also pull doc_metadata to get productName/productSize
    // that the user filled in during upload.
    console.log('\n[STEP 2] Building doc_metadata lookup map...');
    const metaDocs = await db.collection('doc_metadata').find({}).toArray();
    const metaMap = new Map();
    for (const m of metaDocs) {
        // keyed by originalId which matches document_id in chunks
        if (m.originalId) metaMap.set(String(m.originalId), m);
        if (m.fileName) metaMap.set(m.fileName, m);
    }
    console.log(`  Loaded ${metaMap.size} entries from doc_metadata.`);

    console.log('\n[STEP 3] Rebuilding search_blob for CHUNKS collection...');
    const chunks = await db.collection('chunks').find({}).toArray();
    let chunkUpdated = 0;

    for (const chunk of chunks) {
        const chunkMeta = chunk.metadata || {};

        // Look up the richer doc_metadata record (has productName, productSize, etc.)
        const docId = String(chunk.document_id || chunk.file_id || '');
        const richMeta = metaMap.get(docId) || metaMap.get(chunk.file_name) || {};

        const userKeywordsRaw = richMeta.rawKeywords || '';
        const userKeywordsArr = Array.isArray(richMeta.keywords) ? richMeta.keywords : [];

        const newBlob = [
            chunk.chunk_text || '',
            chunkMeta.product || richMeta.productName || '',
            chunkMeta.company || richMeta.clientName || '',
            chunkMeta.year || richMeta.year || '',
            chunkMeta.project_no || richMeta.projectName || '',
            richMeta.productSize || '',
            chunk.file_name || '',
            userKeywordsRaw,
            ...userKeywordsArr,
            ...(Array.isArray(chunk.keywords) ? chunk.keywords : [])
        ].join(' ').toLowerCase().trim();

        if (chunk.search_blob !== newBlob) {
            await db.collection('chunks').updateOne(
                { _id: chunk._id },
                { $set: { search_blob: newBlob } }
            );
            chunkUpdated++;
        }
    }
    console.log(`[STEP 3 DONE] ${chunkUpdated}/${chunks.length} chunks updated.`);

    await mongoClient.close();
    console.log('\n✅ Migration complete! All search blobs now contain full metadata.\n');
}

run().catch(err => {
    console.error('Migration failed:', err);
    process.exit(1);
});
