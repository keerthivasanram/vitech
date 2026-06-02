'use strict';
/**
 * Backfill script — Phase 2 of the dimension-aware retrieval architecture.
 *
 * Iterates every chunk in the `chunks` collection and:
 *   1. Re-extracts dimensions using the v2 parser (multi-dim with roles)
 *   2. Builds the flat `dim_index` map (role → unique mm values)
 *   3. Builds enriched `dim_signatures` text-form array
 *   4. Stamps `dim_extracted_version: 2` so future runs can skip
 *
 * Safe to re-run. Chunks already at version 2 are skipped unless `--force` is passed.
 *
 *   node backfill_dim_v2.js                # backfill chunks missing the v2 schema
 *   node backfill_dim_v2.js --force        # re-extract every chunk regardless of version
 *   node backfill_dim_v2.js --limit 100    # cap to first 100 (testing)
 *   node backfill_dim_v2.js --file <name>  # only chunks of a specific file
 */

require('dotenv').config();
const { initDb, client } = require('./db');
const { extractDimensions } = require('./services/dimensionExtractor.v2');

// ─── Helpers (mirrored from fileProcessor.js to keep this script standalone) ──

function buildDimIndex(dimensions) {
    const idx = {};
    for (const d of dimensions || []) {
        if (d.value_mm == null) continue;
        const field = `${d.role}_mm`;
        if (!idx[field]) idx[field] = [];
        const rounded = Math.round(d.value_mm * 100) / 100;
        if (!idx[field].includes(rounded)) idx[field].push(rounded);
    }
    return idx;
}

function buildDimSignatures(dimensions) {
    const sigs = new Set();
    for (const d of dimensions || []) {
        if (d.value_mm == null) continue;
        const mm = Math.round(d.value_mm);
        sigs.add(`${mm}mm`);
        if (d.role === 'diameter')  sigs.add(`${mm}mm dia`);
        if (d.role === 'thickness') sigs.add(`${mm}mm thk`);
        if (d.role === 'depth')     sigs.add(`${mm}mm depth`);
        if (d.role === 'height')    sigs.add(`${mm}mm height`);
    }
    return [...sigs];
}

// ─── Main ────────────────────────────────────────────────────────────────────

async function main() {
    const args = process.argv.slice(2);
    const force = args.includes('--force');
    const limitIdx = args.indexOf('--limit');
    const limit = limitIdx >= 0 ? parseInt(args[limitIdx + 1], 10) : 0;
    const fileIdx = args.indexOf('--file');
    const file = fileIdx >= 0 ? args[fileIdx + 1] : null;

    const db = await initDb();

    const filter = {};
    if (!force) filter.dim_extracted_version = { $ne: 2 };
    if (file) filter.file_name = file;

    const total = await db.collection('chunks').countDocuments(filter);
    console.log(`[BACKFILL] target chunks: ${total}${force ? ' (forced re-extraction)' : ''}${file ? ` file=${file}` : ''}`);
    if (total === 0) {
        console.log('[BACKFILL] nothing to do');
        await client.close();
        return;
    }

    const cursor = db.collection('chunks').find(filter).project({ _id: 1, chunk_text: 1, hasDimensions: 1, metadata: 1 });
    if (limit > 0) cursor.limit(limit);

    let processed = 0, updated = 0, withDims = 0;
    const BATCH = 100;
    let buffer = [];

    for await (const c of cursor) {
        processed++;
        const { dimensions } = extractDimensions(c.chunk_text || '', {
            source: 'inline',
            minConfidence: 0.55
        });

        const dim_index = buildDimIndex(dimensions);
        const dim_signatures_new = buildDimSignatures(dimensions);
        const hasAny = dimensions.length > 0 || !!c.hasDimensions;

        if (dimensions.length > 0) withDims++;

        // Back-fill legacy metadata.dimensions.{length,width,height} from v2 — highest-confidence
        // per role, falling back to whatever's already stored on the chunk. Makes single-axis-only
        // files visible to the legacy retrieval/filter path that reads metadata.dimensions.width.
        const pickRoleM = (role) => {
            let best = null;
            for (const d of dimensions) {
                if (d.role !== role) continue;
                if (!best || (d.confidence || 0) > (best.confidence || 0)) best = d;
            }
            return best ? best.value_m : null;
        };
        const existing = (c.metadata && c.metadata.dimensions) || {};
        const legacyDim = {
            length: pickRoleM('length') || existing.length || null,
            width:  pickRoleM('width')  || existing.width  || null,
            height: pickRoleM('height') || existing.height || null
        };

        buffer.push({
            updateOne: {
                filter: { _id: c._id },
                update: {
                    $set: {
                        dimensions,
                        dim_index,
                        dim_signatures: dim_signatures_new,
                        dim_extracted_version: 2,
                        hasDimensions: hasAny,
                        'metadata.hasDimensions': hasAny,
                        'metadata.dimensions': legacyDim
                    }
                }
            }
        });

        if (buffer.length >= BATCH) {
            const res = await db.collection('chunks').bulkWrite(buffer, { ordered: false });
            updated += res.modifiedCount;
            buffer = [];
            if (processed % 500 === 0) console.log(`[BACKFILL] ${processed}/${total} processed, ${withDims} with dims, ${updated} updated`);
        }
    }
    if (buffer.length > 0) {
        const res = await db.collection('chunks').bulkWrite(buffer, { ordered: false });
        updated += res.modifiedCount;
    }

    console.log(`\n[BACKFILL] done — processed ${processed}, dims-bearing ${withDims}, updated ${updated}`);

    // Sample report
    const sampleAgg = await db.collection('chunks').aggregate([
        { $match: { dim_extracted_version: 2, dimensions: { $exists: true, $ne: [] } } },
        { $unwind: '$dimensions' },
        { $group: { _id: '$dimensions.role', count: { $sum: 1 } } },
        { $sort: { count: -1 } }
    ]).toArray();
    console.log('\n[BACKFILL] role distribution after backfill:');
    sampleAgg.forEach(r => console.log(`  ${r._id.padEnd(12)} → ${r.count}`));

    if (client?.close) await client.close().catch(() => {});
    process.exit(0);
}

main().catch(err => { console.error('[BACKFILL_FATAL]', err); process.exit(1); });
