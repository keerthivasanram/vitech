const { getDb, initDb } = require('./backend/db');
const { parseDimensions } = require('./backend/services/dimensionExtractor');

async function repair() {
    try {
        await initDb();
        const db = getDb();
        console.log("--- REPAIR START ---");

        // 1. Repair Documents
        const docs = await db.collection('documents').find({ hasDimensions: { $exists: false } }).toArray();
        console.log(`Found ${docs.length} documents without dimension metadata. Repairing...`);
        for (const doc of docs) {
            const dimensions = parseDimensions(doc.extracted_text || "");
            const hasDims = !!(dimensions && (dimensions.L || dimensions.W || dimensions.H));
            await db.collection('documents').updateOne({ _id: doc._id }, { 
                $set: { 
                    hasDimensions: hasDims,
                    length: doc.length || (dimensions?.L ? dimensions.L / 1000 : null),
                    width: doc.width || (dimensions?.W ? dimensions.W / 1000 : null),
                    height: doc.height || (dimensions?.H ? dimensions.H / 1000 : null)
                } 
            });
        }

        // 2. Repair Chunks
        const chunks = await db.collection('chunks').find({ hasDimensions: { $exists: false } }).toArray();
        console.log(`Found ${chunks.length} chunks without dimension metadata. Repairing...`);
        for (const chunk of chunks) {
            const dimensions = parseDimensions(chunk.chunk_text || chunk.search_blob || "");
            const hasDims = !!(dimensions && (dimensions.L || dimensions.W || dimensions.H));
            await db.collection('chunks').updateOne({ _id: chunk._id }, { 
                $set: { 
                    hasDimensions: hasDims,
                    "metadata.hasDimensions": hasDims,
                    "metadata.dimensions": hasDims ? {
                        length: dimensions.L / 1000,
                        width:  dimensions.W / 1000,
                        height: dimensions.H / 1000
                    } : null
                } 
            });
        }

        console.log("--- REPAIR COMPLETE ---");
        process.exit(0);
    } catch (e) {
        console.error(e);
        process.exit(1);
    }
}

repair();
