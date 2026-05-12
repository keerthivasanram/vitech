const { MongoClient } = require('mongodb');
require('dotenv').config({ path: 'D:/user1/Desktop/searchengine/backend/.env' });

async function listDbs() {
  const uri = process.env.MONGODB_URI || 'mongodb://localhost:27017/technical_search_db';
  const client = new MongoClient(uri);
  try {
    await client.connect();
    const admin = client.db().admin();
    const dbs = await admin.listDatabases();
    console.log('Databases:', dbs.databases.map(d => d.name));
    
    for (const dbInfo of dbs.databases) {
        const db = client.db(dbInfo.name);
        const collections = await db.listCollections().toArray();
        console.log(`DB: ${dbInfo.name} -> Collections:`, collections.map(c => c.name));
        
        if (dbInfo.name === 'technical_search_db') {
            const counts = {};
            for (const coll of collections) {
                counts[coll.name] = await db.collection(coll.name).countDocuments();
            }
            console.log(`Counts for technical_search_db:`, counts);
        }
    }
  } catch (err) {
    console.error(err);
  } finally {
    await client.close();
  }
}

listDbs();
