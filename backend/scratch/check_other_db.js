const { MongoClient } = require('mongodb');

async function checkOtherDb() {
  const uri = 'mongodb://localhost:27017';
  const client = new MongoClient(uri);
  try {
    await client.connect();
    const db = client.db('technical_search');
    
    const docCount = await db.collection('documents').countDocuments();
    const chunkCount = await db.collection('chunks').countDocuments();
    
    console.log(`DB: technical_search`);
    console.log(`Documents: ${docCount}`);
    console.log(`Chunks: ${chunkCount}`);
    
    const docNames = await db.collection('documents').find({}, { projection: { name: 1 } }).toArray();
    console.log('Sample Names:', docNames.map(d => d.name));
  } catch (err) {
    console.error(err);
  } finally {
    await client.close();
  }
}

checkOtherDb();
