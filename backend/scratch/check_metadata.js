const { MongoClient } = require('mongodb');
require('dotenv').config({ path: 'D:/user1/Desktop/searchengine/backend/.env' });

async function checkMetadata() {
  const uri = process.env.MONGODB_URI || 'mongodb://localhost:27017/technical_search_db';
  const client = new MongoClient(uri);
  try {
    await client.connect();
    const db = client.db();
    
    const types = await db.collection('doc_metadata').aggregate([
        { $group: { _id: "$type", count: { $sum: 1 } } }
    ]).toArray();
    
    console.log('Metadata Types:', types);
    
    const samples = await db.collection('doc_metadata').find({}).limit(20).toArray();
    console.log('Sample Metadata Names:', samples.map(s => s.fileName));
  } catch (err) {
    console.error(err);
  } finally {
    await client.close();
  }
}

checkMetadata();
