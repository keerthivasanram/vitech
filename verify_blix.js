const { getDb, initDb } = require('./backend/db');

async function check() {
    try {
        await initDb();
        const db = getDb();
        
        console.log("--- DOCUMENT CHECK ---");
        const doc = await db.collection('documents').findOne({ name: /blix/i });
        if (doc) {
            console.log(`Document Found: ${doc.name}`);
            console.log(`ID: ${doc._id}`);
            console.log(`Has extracted_text: ${!!doc.extracted_text}`);
            console.log(`Text Length: ${doc.extracted_text ? doc.extracted_text.length : 0}`);
            console.log(`hasDimensions: ${doc.hasDimensions}`);
            console.log(`Dimensions: ${JSON.stringify({L: doc.length, W: doc.width, H: doc.height})}`);
        } else {
            console.log("No document matching 'blix' found.");
        }

        console.log("\n--- CHUNK CHECK ---");
        const chunks = await db.collection('chunks').find({ file_name: /blix/i }).toArray();
        console.log(`Total Chunks for 'blix': ${chunks.length}`);
        if (chunks.length > 0) {
            console.log(`First Chunk Metadata Dimensions: ${JSON.stringify(chunks[0].metadata?.dimensions)}`);
            console.log(`First Chunk hasDimensions: ${chunks[0].hasDimensions}`);
            console.log(`First Chunk Context: ${chunks[0].chunk_text?.substring(0, 50)}...`);
        }

        process.exit(0);
    } catch (e) {
        console.error(e);
        process.exit(1);
    }
}

check();
