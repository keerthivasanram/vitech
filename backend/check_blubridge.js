const { MongoClient } = require('mongodb');
require('dotenv').config();

const uri = process.env.MONGODB_URI || 'mongodb://localhost:27017/technical_search_db';

async function checkDetails() {
    const client = new MongoClient(uri);
    try {
        await client.connect();
        const db = client.db();
        
        // Search for the document again to get its full data
        const doc = await db.collection('documents').findOne({ 
            $or: [
                { name: /bluebridfe/i },
                { fileName: /bluebridfe/i }
            ]
        });
        
        if (!doc) {
            console.log('Target document not found.');
            return;
        }

        console.log(`\n📄 DOCUMENT: ${doc.name || doc.fileName}`);
        console.log(`--------------------------------------------------`);
        
        // Check Extracted Text
        const textLength = doc.extracted_text ? doc.extracted_text.length : 0;
        console.log(`Extracted Text Found: ${textLength > 0 ? 'YES ✅' : 'NO ❌'}`);
        if (textLength > 0) {
            console.log(`Text Size: ${textLength} characters`);
            console.log(`Preview: "${doc.extracted_text.substring(0, 200)}..."`);
        }
        
        // Check Chunks
        // Using both doc._id and doc.original_id just in case
        const chunkCount = await db.collection('chunks').countDocuments({ 
            $or: [
                { document_id: doc._id }, 
                { document_id: doc.original_id },
                { fileName: doc.name }
            ]
        });
        
        console.log(`Chunks Found: ${chunkCount > 0 ? 'YES ✅' : 'NO ❌'}`);
        console.log(`Total Chunks: ${chunkCount}`);
        
        if (chunkCount > 0) {
            const firstChunk = await db.collection('chunks').findOne({ 
                $or: [
                    { document_id: doc._id }, 
                    { document_id: doc.original_id },
                    { fileName: doc.name }
                ]
            });
            console.log(`Chunk Sample: "${firstChunk.chunk_text.substring(0, 150)}..."`);
        }

    } catch (err) {
        console.error('CRITICAL ERROR:', err);
    } finally {
        await client.close();
    }
}

checkDetails();
