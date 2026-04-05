/**
 * Migration Script: One-time backfill for 'hasDimensions' flag on legacy documents.
 * Ensures that files ingested before the dimension matching upgrade become discoverable.
 */
const { getDb } = require('./db');
const { parseDimensions } = require('./services/dimensionExtractor');

async function migrate() {
    const db = getDb();
    console.log("Starting Dimension Migration (High Speed Mode)...");
    
    // 1. Process Documents Collection
    const docs = await db.collection('documents').find({ hasDimensions: { $exists: false } }).toArray();
    console.log(`Found ${docs.length} documents requiring metadata intelligence.`);
    
    let docUpdates = 0;
    for (const doc of docs) {
        // Try extracting from text if available
        const extracted = doc.extracted_text || "";
        const dimensions = parseDimensions(extracted);
        
        if (dimensions && (dimensions.L || dimensions.W || dimensions.H)) {
            await db.collection('documents').updateOne({ _id: doc._id }, { 
                $set: { 
                    hasDimensions: true,
                    // Store normalized meters (L/W/H) if not present
                    length: doc.length || (dimensions.L ? dimensions.L / 1000 : null),
                    width: doc.width || (dimensions.W ? dimensions.W / 1000 : null),
                    height: doc.height || (dimensions.H ? dimensions.H / 1000 : null)
                } 
            });
            docUpdates++;
        } else {
            // Even if no dimensions found, set to false to prevent re-processing
            await db.collection('documents').updateOne({ _id: doc._id }, { $set: { hasDimensions: false } });
        }
    }
    console.log(`✓ Documents updated: ${docUpdates}`);

    // 2. Process Chunks Collection
    // Since chunks are many, we process them in batches
    const chunksCursor = db.collection('chunks').find({ hasDimensions: { $exists: false } });
    let chunkUpdates = 0;
    let totalProcessed = 0;

    while (await chunksCursor.hasNext()) {
        const chunk = await chunksCursor.next();
        totalProcessed++;
        
        const dimensions = parseDimensions(chunk.chunk_text || chunk.search_blob || "");
        if (dimensions && (dimensions.L || dimensions.W || dimensions.H)) {
            await db.collection('chunks').updateOne({ _id: chunk._id }, { 
                $set: { 
                    hasDimensions: true,
                    "metadata.hasDimensions": true,
                    "metadata.dimensions": {
                        length: dimensions.L ? dimensions.L / 1000 : null,
                        width:  dimensions.W ? dimensions.W / 1000 : null,
                        height: dimensions.H ? dimensions.H / 1000 : null
                    }
                } 
            });
            chunkUpdates++;
        } else {
            await db.collection('chunks').updateOne({ _id: chunk._id }, { 
                $set: { hasDimensions: false, "metadata.hasDimensions": false } 
            });
        }
        
        if (totalProcessed % 100 === 0) console.log(`...Processed ${totalProcessed} chunks`);
    }

    console.log(`✓ Chunks updated: ${chunkUpdates}`);
    console.log("Migration Complete. Neural Grid Synchronized.");
    process.exit(0);
}

migrate().catch(err => {
    console.error("MIGRATION_ERROR:", err);
    process.exit(1);
});
