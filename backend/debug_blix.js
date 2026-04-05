const { getDb } = require('./db');

async function debugBlix() {
    try {
        const db = getDb();
        console.log("Searching for 'blix' files...");
        const docs = await db.collection('documents').find({
            $or: [
                { name: /blix/i },
                { extracted_text: /blix/i }
            ]
        }).toArray();
        
        console.log(`Found ${docs.length} matches.`);
        for (const doc of docs) {
            console.log("\n--- Document Found ---");
            console.log(`Name: ${doc.name}`);
            console.log(`ID: ${doc._id}`);
            console.log(`hasDimensions: ${doc.hasDimensions}`);
            console.log(`Dimensions (Top-Level): ${JSON.stringify({L: doc.L, W: doc.W, H: doc.H})}`);
            
            // Check chunks
            const chunks = await db.collection('chunks').find({ file_name: doc.name }).toArray();
            console.log(`Chunk count: ${chunks.length}`);
            if (chunks.length > 0) {
                console.log(`First chunk hasDimensions: ${chunks[0].hasDimensions}`);
                console.log(`First chunk metadata dimensions: ${JSON.stringify(chunks[0].metadata?.dimensions)}`);
                console.log(`First chunk search_blob snippet: ${chunks[0].search_blob?.substring(0, 200)}`);
            }
        }
    } catch (e) {
        console.error("DEBUG_ERROR:", e);
    }
    process.exit(0);
}

debugBlix();
