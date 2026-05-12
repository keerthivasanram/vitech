'use strict';

/**
 * One-time migration: re-extracts dimensions from each chunk's own text
 * and updates metadata.dimensions + hasDimensions correctly.
 *
 * Run ONCE after deploying the per-chunk extraction fix in fileProcessor.js:
 *   node backend/jobs/reindexChunkDimensions.js
 *
 * This corrects the old bug where all chunks in a document shared the same
 * dimension values extracted from the full document text.
 */

require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const { MongoClient } = require('mongodb');
const { parseDimensions } = require('../services/dimensionExtractor');

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/technical_search_db';
const BATCH_SIZE = 200;

async function run() {
    const client = await MongoClient.connect(MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
    const db = client.db();
    console.log('[REINDEX] Connected to MongoDB');

    const total = await db.collection('chunks').countDocuments();
    console.log(`[REINDEX] Total chunks to process: ${total}`);

    const cursor = db.collection('chunks').find(
        {},
        { projection: { _id: 1, chunk_text: 1, search_blob: 1 } }
    );

    let processed = 0;
    let withDims = 0;
    const ops = [];

    while (await cursor.hasNext()) {
        const chunk = await cursor.next();
        const text = chunk.chunk_text || chunk.search_blob || '';
        const dims = parseDimensions(text) || {};
        const hasDims = !!(dims.L || dims.W || dims.H);

        // Build dimension signatures in mm for hybrid search
        const dimSignatures = [];
        if (dims.L) dimSignatures.push(`${Math.round(dims.L * 1000)}mm`);
        if (dims.W) dimSignatures.push(`${Math.round(dims.W * 1000)}mm`);
        if (dims.H) dimSignatures.push(`${Math.round(dims.H * 1000)}mm`);
        if (dimSignatures.length > 1) dimSignatures.push([...dimSignatures].join('x'));

        ops.push({
            updateOne: {
                filter: { _id: chunk._id },
                update: {
                    $set: {
                        hasDimensions: hasDims,
                        dim_signatures: dimSignatures,
                        'metadata.hasDimensions': hasDims,
                        'metadata.dimensions': {
                            length: dims.L || null,
                            width:  dims.W || null,
                            height: dims.H || null
                        }
                    }
                }
            }
        });

        if (hasDims) withDims++;
        processed++;

        // Flush in batches
        if (ops.length >= BATCH_SIZE) {
            await db.collection('chunks').bulkWrite(ops, { ordered: false });
            ops.length = 0;
            process.stdout.write(`\r[REINDEX] ${processed}/${total} processed, ${withDims} have dimensions`);
        }
    }

    // Flush remaining
    if (ops.length > 0) {
        await db.collection('chunks').bulkWrite(ops, { ordered: false });
    }

    console.log(`\n[REINDEX DONE] ${processed} chunks processed, ${withDims} have valid dimensions`);
    await client.close();
}

run().catch(err => {
    console.error('[REINDEX ERROR]', err);
    process.exit(1);
});
