const { MongoClient } = require('mongodb');
require('dotenv').config({ path: 'd:/user1/Desktop/searchengine/backend/.env' });

async function checkUsers() {
  const uri = process.env.MONGODB_URI || 'mongodb://localhost:27017/technical_search_db';
  const client = new MongoClient(uri);
  try {
    await client.connect();
    const db = client.db();
    
    const users = await db.collection('users').find({}, { projection: { password: 0 } }).toArray();
    console.log('--- Users ---');
    console.log(JSON.stringify(users, null, 2));
  } catch (err) {
    console.error(err);
  } finally {
    await client.close();
  }
}

checkUsers();
