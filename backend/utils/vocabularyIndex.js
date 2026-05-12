'use strict';

/**
 * Vocabulary index built from the live chunks collection — used for "did you mean"
 * suggestions when a query returns zero results AND the hardcoded spellCorrect vocab
 * couldn't help (e.g. company names like "MECCANOTECNICA" that aren't in COMPANY_LIST).
 *
 * Built lazily on first call, cached in memory with a 10-minute TTL.
 */

const { getDb } = require('../db');

let cache = {
    terms: null,         // Array<string> of unique vocabulary terms
    builtAt: 0,
    building: null       // pending Promise while a build is in flight (dedup concurrent calls)
};
const TTL_MS = 10 * 60 * 1000;

// Damerau-Levenshtein with adjacent-transposition support
function damerauLevenshtein(a, b) {
    if (a === b) return 0;
    if (!a.length) return b.length;
    if (!b.length) return a.length;
    const m = a.length, n = b.length;
    const d = Array.from({ length: m + 1 }, (_, i) => Array.from({ length: n + 1 }, (_, j) => i === 0 ? j : j === 0 ? i : 0));
    for (let i = 1; i <= m; i++) {
        for (let j = 1; j <= n; j++) {
            const cost = a[i - 1] === b[j - 1] ? 0 : 1;
            d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
            if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
                d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + cost);
            }
        }
    }
    return d[m][n];
}

/**
 * Build the vocabulary by scanning a bounded set of chunks for distinct terms.
 * Pulls file_name (always indexed) and search_blob fields, tokenises, filters.
 */
async function buildVocabulary() {
    const db = getDb();
    const terms = new Set();

    // file_name field — every chunk has it, but dedupe by file_name to avoid scanning identical strings
    const fileNameDocs = await db.collection('chunks')
        .aggregate([
            { $group: { _id: '$file_name' } },
            { $match: { _id: { $ne: null } } },
            { $limit: 5000 }
        ])
        .toArray()
        .catch(() => []);
    for (const d of fileNameDocs) {
        const fn = (d._id || '').toLowerCase().replace(/\.[a-z0-9]+$/, '');
        for (const tok of fn.split(/[^a-z0-9]+/)) {
            if (tok.length >= 4 && !/^\d+$/.test(tok)) terms.add(tok);
        }
    }

    // search_blob — sample to bound cost
    const blobs = await db.collection('chunks')
        .find({ search_blob: { $exists: true, $ne: '' } })
        .project({ search_blob: 1 })
        .limit(2000)
        .toArray()
        .catch(() => []);
    for (const b of blobs) {
        const sb = (b.search_blob || '').toLowerCase();
        for (const tok of sb.split(/[^a-z0-9]+/)) {
            if (tok.length >= 4 && tok.length <= 25 && !/^\d+$/.test(tok)) terms.add(tok);
        }
    }

    cache.terms = Array.from(terms);
    cache.builtAt = Date.now();
    console.log(`[VOCABULARY] Built index with ${cache.terms.length} distinct terms`);
    return cache.terms;
}

async function getVocabulary() {
    if (cache.terms && (Date.now() - cache.builtAt) < TTL_MS) return cache.terms;
    if (cache.building) return cache.building;
    cache.building = buildVocabulary().finally(() => { cache.building = null; });
    return cache.building;
}

/**
 * Return up to N best did-you-mean candidates for a query word.
 * Filters by length similarity and a max edit distance proportional to word length.
 */
async function suggestDidYouMean(word, max = 3) {
    if (!word || word.length < 4) return [];
    const lower = word.toLowerCase();
    const allowed = lower.length <= 6 ? 1 : lower.length <= 10 ? 2 : 3;

    const vocab = await getVocabulary();
    const results = [];
    for (const v of vocab) {
        if (v === lower) return []; // already valid — no suggestion needed
        if (Math.abs(v.length - lower.length) > allowed) continue;
        const d = damerauLevenshtein(lower, v);
        if (d <= allowed) results.push({ term: v, distance: d });
    }
    results.sort((a, b) => a.distance - b.distance || a.term.length - b.term.length);
    return results.slice(0, max).map(r => r.term);
}

module.exports = { suggestDidYouMean, getVocabulary };
