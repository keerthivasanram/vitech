const { MongoClient } = require('mongodb');
require('dotenv').config({ path: './backend/.env' });

const uri = process.env.MONGODB_URI || 'mongodb://localhost:27017/technical_search_db';

async function checkFile() {
    const client = new MongoClient(uri);
    try {
        await client.connect();
        const db = client.db();
        console.log(`Connected to ${db.databaseName}`);
        
        const query = { 
            $or: [
                { name: { $regex: /blubridge/i } },
                { fileName: { $regex: /blubridge/i } },
                { original_id: { $regex: /blubridge/i } }
            ]
        };
        
        const documents = await db.collection('documents').find(query).toArray();
        
        if (documents.length > 0) {
            console.log(`Found ${documents.length} document(s) matching "blubridge":`);
            documents.forEach(doc => {
                console.log(`- ID: ${doc._id}, Name: ${doc.name || doc.fileName}, Client: ${doc.client}, Project: ${doc.project}`);
            });
        } else {
            console.log('No documents found matching "blubridge".');
            
            // Check processing queue just in case
            const queueDocs = await db.collection('processing_queue').find({ file_path: { $regex: /blubridge/i } }).toArray();
            if (queueDocs.length > 0) {
                console.log(`Found ${queueDocs.length} item(s) in processing_queue matching "blubridge":`);
                queueDocs.forEach(doc => {
                    console.log(`- Path: ${doc.file_path}, Status: ${doc.status}`);
                });
            }
        }
    } catch (err) {
        console.error('Error:', err);
    } finally {
        await client.close();
    }
}

checkFile();
