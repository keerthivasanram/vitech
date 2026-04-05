const { getDb, initDb } = require('./backend/db');
const { parseDimensions } = require('./backend/services/dimensionExtractor');

async function restore() {
    try {
        await initDb();
        const db = getDb();
        console.log("--- RESTORE START ---");

        // 1. Restore Documents
        const docs = await db.collection('documents').find({ hasDimensions: true }).toArray();
        console.log(`Found ${docs.length} documents for scale correction. Correcting...`);
        for (const doc of docs) {
            // Re-parse from raw text to ensure correct meters
            const dimensions = parseDimensions(doc.extracted_text || "");
            const hasDims = !!(dimensions && (dimensions.L || dimensions.W || dimensions.H));
            
            if (hasDims) {
                console.log(`[RESTORE_DOC] ${doc.name}: L=${dimensions.L}m`);
                await db.collection('documents').updateOne({ _id: doc._id }, { 
                    $set: { 
                        length: dimensions.L || null,
                        width:  dimensions.W || null,
                        height: dimensions.H || null
                    } 
                });
            }
        }

        // 2. Restore Chunks
        const chunks = await db.collection('chunks').find({ hasDimensions: true }).toArray();
        console.log(`Found ${chunks.length} chunks for scale correction. Correcting...`);
        for (const chunk of chunks) {
            const dimensions = parseDimensions(chunk.chunk_text || chunk.search_blob || "");
            const hasDims = !!(dimensions && (dimensions.L || dimensions.W || dimensions.H));
            
            if (hasDims) {
                await db.collection('chunks').updateOne({ _id: chunk._id }, { 
                    $set: { 
                        "metadata.dimensions": {
                            length: dimensions.L || null,
                            width:  dimensions.W || null,
                            height: dimensions.H || null
                        }
                    } 
                });
            }
        }

        console.log("--- RESTORE COMPLETE ---");
        process.exit(0);
    } catch (e) {
        console.error(e);
        process.exit(1);
    }
}

restore();
