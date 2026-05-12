const { MongoClient } = require('mongodb');
const path = require('path');
require('dotenv').config({ path: 'D:/user1/Desktop/searchengine/backend/.env' });

async function checkDb() {
  const uri = process.env.MONGODB_URI || 'mongodb://localhost:27017/technical_search_db';
  const client = new MongoClient(uri);
  try {
    await client.connect();
    const db = client.db(); // This uses the DB name from the URI
    
    const docCount = await db.collection('documents').countDocuments();
    const assetCount = await db.collection('assets').countDocuments();
    const fileCount = await db.collection('files').countDocuments();
    const metadataCount = await db.collection('doc_metadata').countDocuments();
    
    console.log(`Documents (TEXT): ${docCount}`);
    console.log(`Assets (CAD/IMAGE): ${assetCount}`);
    console.log(`Files (Status): ${fileCount}`);
    console.log(`Metadata records: ${metadataCount}`);
    
    const docNames = await db.collection('documents').find({}, { projection: { name: 1 } }).toArray();
    const assetNames = await db.collection('assets').find({}, { projection: { fileName: 1 } }).toArray();
    
    console.log('--- Samples in DB ---');
    console.log('Docs:', docNames.slice(0, 10).map(d => d.name));
    console.log('Assets:', assetNames.slice(0, 10).map(d => d.fileName));
  } catch (err) {
    console.error(err);
  } finally {
    await client.close();
  }
}

checkDb();
