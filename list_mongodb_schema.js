const { initDb, getDb } = require('./backend/db');

async function listSchema() {
  try {
    await initDb();
    const db = getDb();
    
    console.log('\n--- DOCUMENT COLLECTION SAMPLE ---');
    const doc = await db.collection('documents').findOne({});
    console.log(JSON.stringify(doc, null, 2));

    console.log('\n--- CHUNKS COLLECTION SAMPLE ---');
    const chunk = await db.collection('chunks').findOne({});
    console.log(JSON.stringify(chunk, null, 2));

    process.exit(0);
  } catch (err) {
    process.exit(1);
  }
}

listSchema();
