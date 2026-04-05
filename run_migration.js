const { getDb } = require('./backend/db');
const { parseDimensions } = require('./backend/services/dimensionExtractor');

async function migrate() {
    try {
        const db = getDb();
        console.log("Starting Dimension Migration (Root Mode)...");
        
        // 1. Process Documents Collection
        const docs = await db.collection('documents').find({ hasDimensions: { $exists: false } }).limit(500).toArray();
        console.log(`Found ${docs.length} documents requiring metadata intelligence.`);
        
        for (const doc of docs) {
            const extracted = doc.extracted_text || "";
            const dimensions = parseDimensions(extracted);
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

        // 2. Process Chunks Collection (Update top 1000)
        const chunks = await db.collection('chunks').find({ hasDimensions: { $exists: false } }).limit(1000).toArray();
        console.log(`Processing ${chunks.length} chunks...`);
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

        console.log("Migration Complete.");
        process.exit(0);
    } catch (e) {
        console.error("MIGRATION_ERROR:", e);
        process.exit(1);
    }
}

migrate();
