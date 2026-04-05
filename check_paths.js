const db = require('./backend/db/index.js');

async function checkPaths() {
    try {
        const result = await db.query('SELECT name, path FROM documents LIMIT 50');
        console.log('--- DOCUMENTS TABLE PATHS ---');
        console.table(result.rows);
        process.exit(0);
    } catch (err) {
        console.error(err);
        process.exit(1);
    }
}

checkPaths();
