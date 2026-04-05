const { Client } = require('pg');
require('dotenv').config({ path: './backend/.env' });

async function check() {
  const client = new Client({
    user: process.env.DB_USER,
    host: process.env.DB_HOST,
    database: process.env.DB_NAME,
    password: process.env.DB_PASSWORD,
    port: process.env.DB_PORT,
  });

  try {
    await client.connect();
    console.log('--- Database Consistency Check ---');
    
    const docs = await client.query('SELECT name, COUNT(*) as count FROM documents GROUP BY name HAVING COUNT(*) > 1');
    console.log('\nDuplicated Documents (in documents table):', docs.rows.length);
    docs.rows.forEach(r => console.log(` - ${r.name}: ${r.count} rows`));

    const chunks = await client.query('SELECT file_name, COUNT(*) as count FROM file_chunks GROUP BY file_name ORDER BY count DESC LIMIT 5');
    console.log('\nTop Chunks per File (in file_chunks table):');
    chunks.rows.forEach(r => console.log(` - ${r.file_name}: ${r.count} chunks`));

    const totalDocs = await client.query('SELECT COUNT(*) FROM documents');
    const totalChunks = await client.query('SELECT COUNT(*) FROM file_chunks');
    console.log(`\nTotal Documents: ${totalDocs.rows[0].count}`);
    console.log(`Total Chunks: ${totalChunks.rows[0].count}`);

  } catch (err) {
    console.error(err);
  } finally {
    await client.end();
  }
}

check();
