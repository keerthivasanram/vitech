const fs = require('fs');
const path = require('path');
const { initDb, getDb } = require('../db');
const { processDocument } = require('../workers/processWorker');
require('dotenv').config();

async function forceIngest(filePath) {
    try {
        console.log(`[FORCE_INGEST] Connecting to database...`);
        await initDb();
        const db = getDb();

        if (!fs.existsSync(filePath)) {
            console.error(`[ERROR] File not found at: ${filePath}`);
            process.exit(1);
        }

        const fileName = path.basename(filePath);
        console.log(`[FORCE_INGEST] Starting neural ingestion for: ${fileName}`);

        // Generate a new originalId since it's missing from DB
        const originalId = `${Date.now()}-FORCE`;

        // Run ingestion
        const result = await processDocument(originalId, filePath, {
            fileName: fileName.replace(/^\d+-\d+-/, ''), // Clean timestamp prefix for clean DB entry
            client: 'Unknown',
            project: 'Restored via OCR',
            qn: 'N/A',
            tags: ['OCR_Restored'],
            originalId
        });

        console.log(`[FORCE_INGEST] Done! Result:`, result);
        process.exit(0);

    } catch (err) {
        console.error(`[FATAL] Ingestion failed:`, err);
        process.exit(1);
    }
}

const targetPath = process.argv[2] || path.join(__dirname, '../uploads/1775441989753-162773226-bluebridferesume.pdf');
forceIngest(targetPath);
