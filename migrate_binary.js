const path = require('path');
require('dotenv').config({ path: path.join(__dirname, 'backend', '.env') });
const db = require(path.join(__dirname, 'backend', 'db'));

async function migrate() {
    try {
        console.log('--- INITIALIZING BINARY SCHEMA UPGRADE ---');
        await db.query('ALTER TABLE documents ADD COLUMN IF NOT EXISTS file_data BYTEA');
        await db.query('ALTER TABLE documents ADD COLUMN IF NOT EXISTS mime_type TEXT');
        console.log('--- SCHEMA UPGRADE COMPLETED: BYTEA REGISTRY READY ---');
        process.exit(0);
    } catch (err) {
        console.error('--- MIGRATION FAILED ---');
        console.error(err);
        process.exit(1);
    }
}

migrate();
