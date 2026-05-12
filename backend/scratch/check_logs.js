const { MongoClient } = require('mongodb');
require('dotenv').config({ path: 'D:/user1/Desktop/searchengine/backend/.env' });

async function checkLogs() {
  const uri = process.env.MONGODB_URI || 'mongodb://localhost:27017/technical_search_db';
  const client = new MongoClient(uri);
  try {
    await client.connect();
    const db = client.db();
    
    const logs = await db.collection('activity_logs').find({}).sort({ created_at: -1 }).limit(50).toArray();
    console.log('--- Activity Logs ---');
    logs.forEach(l => console.log(`[${l.created_at}] ${l.action}: ${l.message}`));
    
    const queue = await db.collection('processing_queue').find({}).toArray();
    console.log('--- Processing Queue ---', queue);
  } catch (err) {
    console.error(err);
  } finally {
    await client.close();
  }
}

checkLogs();
