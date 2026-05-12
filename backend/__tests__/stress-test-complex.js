'use strict';
/**
 * Complex search stress test — exercises every recent feature (phrase search,
 * chunk co-occurrence, proximity, dim sequence detection, range queries, RRF,
 * structured-label boost, negative keywords, prefix fallback, did-you-mean, etc.)
 * across varied size + keyword orderings.
 *
 * Run: node backend/__tests__/stress-test-complex.js
 *
 * Diagnostic, NOT assertive: prints intent + top 5 results + which signals fired,
 * so a human can judge quality without needing known expected filenames.
 */

require('dotenv').config({ path: require('path').join(__dirname, '../.env') });

// Suppress backend's verbose console.log during search execution.
// Test runner writes directly to process.stdout to bypass this.
const _origLog = console.log;
const _origWarn = console.warn;
let _silent = true;
console.log  = (...a) => { if (!_silent) _origLog(...a); };
console.warn = (...a) => { if (!_silent) _origWarn(...a); };
function out(s) { process.stdout.write(s + '\n'); }
function loud(fn) { _silent = false; const r = fn(); _silent = true; return r; }

const { initDb, client } = require('../db');
const { parseQueryIntent } = require('../utils/queryParser');
const { correctQuery } = require('../utils/spellCorrect');
const { normalizeCompounds } = require('../utils/keywordConfig');
const SearchOrchestrator = require('../services/search/SearchOrchestrator');

// ─── Colors ──────────────────────────────────────────────────────────────────
const C = {
    reset: '\x1b[0m', dim: '\x1b[2m', bold: '\x1b[1m',
    red: '\x1b[31m', green: '\x1b[32m', yellow: '\x1b[33m',
    blue: '\x1b[34m', magenta: '\x1b[35m', cyan: '\x1b[36m', gray: '\x1b[90m'
};

// ─── Test groups — varied size+keyword orderings ─────────────────────────────
const TEST_GROUPS = [
    {
        title: '1. PURE KEYWORD (no dimensions)',
        cases: [
            'paint booth',
            'scrubber chamber',
            'exhaust blower',
            'pretreatment system',
            'powder coating'
        ]
    },
    {
        title: '2. SINGLE SIZE HINT + KEYWORD (varied order)',
        cases: [
            'paint booth 3000mm',
            '3000mm paint booth',
            '10mm scrubber',
            'scrubber 10mm chamber',
            'blower 60mm',
            '60mm exhaust blower'
        ]
    },
    {
        title: '3. THREE-AXIS DIMENSION + KEYWORD',
        cases: [
            'paint booth 4m x 4m x 2.5m',
            '4m x 4m x 2.5m paint booth',
            'paint 4m booth 4m 2.5m',
            'tank 2000x1500x1000',
            'chamber 3000mm x 1500mm x 2200mm'
        ]
    },
    {
        title: '4. RANGE QUERIES (new feature)',
        cases: [
            'blower 5000-7000 cfm',
            'motor 30 to 50 HP',
            'paint booth 3000-4000mm',
            'pump 100-200 kw'
        ]
    },
    {
        title: '5. NEGATIVE KEYWORDS (new feature)',
        cases: [
            'paint booth -spray',
            'blower -damaged',
            'scrubber chamber -wet'
        ]
    },
    {
        title: '6. PARTIAL-WORD / AS-YOU-TYPE (new feature)',
        cases: [
            'mecc',
            'meccanotec',
            'meccanotecnica',
            'scrumber',           // typo
            'paintbooth'          // compound
        ]
    },
    {
        title: '7. STRUCTURED LABEL QUERIES (new feature)',
        cases: [
            'airflow',
            'capacity',
            'power consumption',
            'heating system specification'
        ]
    },
    {
        title: '8. MIXED CHAOTIC (real-world messy input)',
        cases: [
            'elgi paint booth 3m x 2m -damaged',
            '5000 cfm blower for paint shop',
            'hot air oven 1500 width',
            'armstrong scrubber 38m height',
            'ELGI 1680 L x 1375 W x 1100 H 2024'
        ]
    },
    {
        title: '9. EDGE CASES',
        cases: [
            'a',              // too short
            '123',            // pure number
            'xxx yyy zzz',    // nonsense
            ''                // empty
        ]
    }
];

// ─── Helpers ─────────────────────────────────────────────────────────────────

function fmt(val, w) { return String(val ?? '').padEnd(w).slice(0, w); }
function dim(s) { return `${C.dim}${s}${C.reset}`; }

function intentSummary(intent) {
    const parts = [];
    if (intent.product) parts.push(`${C.cyan}prod=${intent.product}${C.reset}`);
    if (intent.company) parts.push(`${C.cyan}co=${intent.company}${C.reset}`);
    if (intent.year)    parts.push(`yr=${intent.year}`);
    if (intent.dimensions) {
        const d = intent.dimensions;
        parts.push(`${C.magenta}dim=${d.L||'_'}x${d.W||'_'}x${d.H||'_'}${C.reset}`);
    }
    if (intent.singleDimValues?.length > 0) parts.push(`${C.magenta}singleDim=[${intent.singleDimValues.join(',')}]${C.reset}`);
    if (intent.ranges?.length > 0) parts.push(`${C.yellow}ranges=${intent.ranges.map(r => `${r.low}-${r.high}${r.unit||''}`).join(',')}${C.reset}`);
    if (intent.excludeTerms?.length > 0) parts.push(`${C.red}exclude=${intent.excludeTerms.join(',')}${C.reset}`);
    if (intent.productKeywords?.length > 0) parts.push(`kws=[${intent.productKeywords.slice(0,5).join(',')}]`);
    if (intent.expandedKeywords?.length > 0) parts.push(dim(`syn=${intent.expandedKeywords.length}`));
    return parts.join(' ');
}

function detectFeatures(r) {
    // Look at debug_info to detect which signals fired
    const di = r.debug_info || {};
    const features = [];
    if ((di.dim_seq_bonus || 0) >= 3.0) features.push(`${C.magenta}SEQ${C.reset}`);
    if ((di.proximity_score || 0) >= 2.0) features.push(`${C.green}PROX${C.reset}`);
    if ((di.filename_score || 0) >= 4) features.push(`${C.yellow}FN${C.reset}`);
    if ((di.dimension_score || 0) >= 3) features.push(`${C.cyan}DIM${C.reset}`);
    return features.join(' ');
}

async function runQuery(query) {
    const trimmed = (query || '').trim();
    let effective = trimmed;
    const sr = trimmed ? correctQuery(trimmed) : { changed: false };
    if (sr.changed) effective = sr.corrected;
    effective = normalizeCompounds(effective);
    const intent = parseQueryIntent(effective);
    const result = await SearchOrchestrator.executeSearch(
        { query: effective, limit: 5, offset: 0 },
        intent
    );
    return { effective, intent, result, sr };
}

// ─── Main ────────────────────────────────────────────────────────────────────

async function main() {
    out(`\n${C.bold}${C.cyan}═════════════════════════════════════════════════════════════════════════${C.reset}`);
    out(`${C.bold}${C.cyan} COMPLEX SEARCH STRESS TEST — varied size + keyword orderings${C.reset}`);
    out(`${C.bold}${C.cyan}═════════════════════════════════════════════════════════════════════════${C.reset}`);

    try {
        await loud(async () => { await initDb(); }); // surface DB init logs but only those
    } catch (e) {
        console.error(`${C.red}DB init failed:${C.reset}`, e.message);
        process.exit(1);
    }

    let totalQueries = 0, totalHits = 0, totalEmpty = 0;
    const startTime = Date.now();

    for (const group of TEST_GROUPS) {
        out(`\n${C.bold}${C.blue}── ${group.title} ───────────────────────────────${C.reset}`);

        for (const q of group.cases) {
            totalQueries++;
            const t0 = Date.now();
            let resp;
            try {
                resp = await runQuery(q);
            } catch (e) {
                out(`  ${C.red}ERR${C.reset} "${q}" → ${e.message}`);
                continue;
            }
            const dt = Date.now() - t0;
            const { effective, intent, result, sr } = resp;
            const hits = result.results || [];
            const dym = result.didYouMean;

            const corrected = sr.changed ? ` ${dim('→')} ${C.yellow}"${effective}"${C.reset}` : '';
            out(`\n  ${C.bold}"${q}"${C.reset}${corrected}  ${dim(`${dt}ms`)}`);
            const isum = intentSummary(intent);
            if (isum) out(`  ${dim('intent:')} ${isum}`);

            if (hits.length === 0) {
                totalEmpty++;
                let line = `  ${C.red}(no results)${C.reset}`;
                if (dym?.suggestions?.length > 0) line += `  ${C.yellow}did-you-mean:${C.reset} ${dym.suggestions.join(', ')}`;
                out(line);
            } else {
                totalHits += hits.length;
                hits.slice(0, 5).forEach((r, i) => {
                    const sig = detectFeatures(r);
                    const score = (r.score || 0).toFixed(0);
                    const fn = (r.file_name || r.name || '').slice(0, 55);
                    out(`    ${dim(`${i + 1}.`)} ${fmt(score, 4)} ${fn} ${sig}`);
                });
                if (result.facets) {
                    const top3Companies = Object.entries(result.facets.client || {}).sort((a,b)=>b[1]-a[1]).slice(0,3);
                    if (top3Companies.length > 0) {
                        out(`    ${dim('facets.client:')} ${top3Companies.map(([n,c]) => `${n}(${c})`).join(', ')}`);
                    }
                }
            }
        }
    }

    const totalTime = ((Date.now() - startTime) / 1000).toFixed(1);
    out(`\n${C.bold}${C.cyan}═════════════════════════════════════════════════════════════════════════${C.reset}`);
    out(`${C.bold} SUMMARY${C.reset}  ${totalQueries} queries  ·  ${totalHits} total hits  ·  ${C.red}${totalEmpty} empty${C.reset}  ·  ${totalTime}s`);
    out(`${C.bold}${C.cyan}═════════════════════════════════════════════════════════════════════════${C.reset}`);
    out(`${dim('Legend:')}  ${C.magenta}SEQ${C.reset}=dim-seq hit  ${C.green}PROX${C.reset}=proximity  ${C.yellow}FN${C.reset}=filename  ${C.cyan}DIM${C.reset}=dimension match`);

    // close DB to allow exit
    if (client && typeof client.close === 'function') {
        await client.close().catch(() => {});
    }
    process.exit(0);
}

main().catch(err => {
    console.error(`${C.red}FATAL:${C.reset}`, err);
    process.exit(1);
});
