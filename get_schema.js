const db = require('./backend/db');
async function schema() {
  await db.initDb();
  try {
    const docs = await db.query("SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'documents'");
    console.log('DOCUMENTS SCHEMA:');
    console.table(docs.rows);
    const chunks = await db.query("SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'file_chunks'");
    console.log('FILE_CHUNKS SCHEMA:');
    console.table(chunks.rows);
    process.exit(0);
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
}
schema();
