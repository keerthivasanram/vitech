const { MongoClient } = require('mongodb');
require('dotenv').config({ path: 'D:/user1/Desktop/searchengine/backend/.env' });

async function checkStatus() {
  const uri = process.env.MONGODB_URI || 'mongodb://localhost:27017/technical_search_db';
  const client = new MongoClient(uri);
  try {
    await client.connect();
    const db = client.db();
    
    const statuses = await db.collection('files').aggregate([
        { $group: { _id: "$status", count: { $sum: 1 } } }
    ]).toArray();
    
    console.log('File Statuses:', statuses);
    
    const types = await db.collection('files').aggregate([
        { $group: { _id: "$type", count: { $sum: 1 } } }
    ]).toArray();
    console.log('File Types:', types);
    
  } catch (err) {
    console.error(err);
  } finally {
    await client.close();
  }
}

checkStatus();
