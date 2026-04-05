const { MongoClient } = require('mongodb');
require('dotenv').config({ path: './backend/.env' });

async function run() {
    const client = new MongoClient(process.env.MONGODB_URI);
    try {
        await client.connect();
        const db = client.db('technical_search_db');
        const docs = await db.collection('documents').find({}, { projection: { name: 1, dimension_type: 1, length_mm: 1, width_mm: 1, height_mm: 1, extracted_text: 1 } }).toArray();
        console.log(JSON.stringify(docs, null, 2));
    } finally {
        await client.close();
    }
}
run();
