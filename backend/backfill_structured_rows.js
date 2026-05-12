'use strict';
/**
 * One-time backfill: iterate every chunk_0 in MongoDB, call Python /extract-tables
 * with the file's absolute path, and store the resulting structured_rows.
 *
 * Run from backend/ directory:
 *   node backfill_structured_rows.js
 *
 * Requires Python embedding service running on port 8000 (start_ai_server.bat).
 */

require('dotenv').config();
const path = require('path');
const fs = require('fs');
const { initDb, client } = require('./db');
const { extractTables } = require('./utils/embeddingClient');

const UPLOADS_DIR = path.join(__dirname, 'uploads');

async function main() {
    const db = await initDb();
    console.log('Scanning chunk_0 records...');

    const chunks = await db.collection('chunks')
        .find({ chunk_index: 0 })
        .project({ _id: 1, file_name: 1, structured_rows: 1 })
        .toArray();
    console.log(`Found ${chunks.length} chunk_0 records`);

    let attempted = 0, populated = 0, skipped = 0, notFound = 0, errors = 0;

    for (const c of chunks) {
        // Skip if already populated
        if (Array.isArray(c.structured_rows) && c.structured_rows.length > 0) {
            skipped++;
            continue;
        }
        // Find the actual uploaded file by suffix match (uploads have prefix like "1778497083761-...")
        const target = c.file_name;
        if (!target) { notFound++; continue; }
        let fileOnDisk = null;
        try {
            const dirEntries = fs.readdirSync(UPLOADS_DIR);
            // Match by ends-with original filename (after the suffix-suffix-prefix)
            fileOnDisk = dirEntries.find(f => f.endsWith(target));
        } catch (e) {
            console.error('Could not read uploads dir:', e.message);
            break;
        }
        if (!fileOnDisk) { notFound++; continue; }
        const absPath = path.join(UPLOADS_DIR, fileOnDisk).replace(/\\/g, '/');

        attempted++;
        try {
            const rows = await extractTables(absPath);
            if (Array.isArray(rows) && rows.length > 0) {
                await db.collection('chunks').updateOne(
                    { _id: c._id },
                    { $set: { structured_rows: rows } }
                );
                populated++;
                console.log(`✓ ${target} → ${rows.length} rows`);
            }
        } catch (e) {
            errors++;
            console.warn(`✗ ${target} → ${e.message}`);
        }
    }

    console.log('\n─── Backfill summary ───');
    console.log(`Total chunk_0:    ${chunks.length}`);
    console.log(`Already had rows: ${skipped}`);
    console.log(`File not found:   ${notFound}`);
    console.log(`Attempted:        ${attempted}`);
    console.log(`Successfully populated: ${populated}`);
    console.log(`Errors:           ${errors}`);
    if (client?.close) await client.close().catch(() => {});
    process.exit(0);
}

main().catch(e => { console.error('FATAL:', e); process.exit(1); });
