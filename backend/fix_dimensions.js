const { MongoClient } = require('mongodb');
require('dotenv').config();

async function fixDimensions() {
    const uri = process.env.MONGODB_URI || 'mongodb://localhost:27017/technical_search_db';
    const client = new MongoClient(uri);
    try {
        await client.connect();
        const db = client.db();
        
        const chunksCollection = db.collection('chunks');
        
        // Find chunks that have dimensions stored
        const chunks = await chunksCollection.find({ "metadata.hasDimensions": true }).toArray();
        let updatedCount = 0;
        
        for (const chunk of chunks) {
            const dims = chunk.metadata.dimensions;
            if (dims) {
                let needsUpdate = false;
                // If the values are extremely small (e.g. divided by 1000 unexpectedly)
                // Wait, some values might legitimately be small if they were entered in mm originally but the code divided it by 1000 so they look extremely small now.
                // 2000mm -> parseDimensions gave 2. The bug divided by 1000, storing 0.002
                // A normal dimension like 2.5 meters -> parseDimensions gave 2.5. The bug divided by 1000, storing 0.0025.
                // So any dimension less than like 0.1 is suspect.
                const newDims = { ...dims };
                if (dims.length !== null && dims.length < 0.1) { newDims.length = dims.length * 1000; needsUpdate = true; }
                if (dims.width !== null && dims.width < 0.1) { newDims.width = dims.width * 1000; needsUpdate = true; }
                if (dims.height !== null && dims.height < 0.1) { newDims.height = dims.height * 1000; needsUpdate = true; }
                
                if (needsUpdate) {
                    await chunksCollection.updateOne(
                        { _id: chunk._id },
                        { $set: { "metadata.dimensions": newDims } }
                    );
                    updatedCount++;
                    console.log(`Updated chunk ${chunk._id} dims to L:${newDims.length}, W:${newDims.width}, H:${newDims.height}`);
                }
            }
        }
        
        // Same for documents collection
        const docsCollection = db.collection('documents');
        const docs = await docsCollection.find({ hasDimensions: true }).toArray();
        let docsUpdatedCount = 0;
        
        for (const doc of docs) {
            let needsUpdate = false;
            let updateSet = {};
            if (doc.L !== null && doc.L < 0.1) { updateSet.L = doc.L * 1000; needsUpdate = true; }
            if (doc.W !== null && doc.W < 0.1) { updateSet.W = doc.W * 1000; needsUpdate = true; }
            if (doc.H !== null && doc.H < 0.1) { updateSet.H = doc.H * 1000; needsUpdate = true; }
            
            if (needsUpdate) {
                await docsCollection.updateOne(
                    { _id: doc._id },
                    { $set: updateSet }
                );
                docsUpdatedCount++;
                console.log(`Updated doc ${doc._id} dims to `, updateSet);
            }
        }
        
        console.log(`Fixed dimensions for ${updatedCount} chunks and ${docsUpdatedCount} documents.`);
    } catch (e) {
        console.error(e);
    } finally {
        await client.close();
    }
}

fixDimensions();
