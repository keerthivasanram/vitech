'use strict';

const { parseDimensions } = require('../dimensionExtractor');
const { compareAxis } = require('./searchUtils');

// Returns { hitChunks, dimPassCache } after filtering to only chunks that pass axis tolerance.
function applyDimensionPreFilter(hitChunks, intent) {
    if (!intent.dimensions) return { hitChunks, dimPassCache: new Map() };

    const iDims    = intent.dimensions;
    const specAxes = ['L', 'W', 'H'].filter(k => iDims[k] !== null && iDims[k] !== undefined);
    const axisMap  = { L: ['L', 'length'], W: ['W', 'width'], H: ['H', 'height'] };
    const dimPassCache = new Map();

    const filtered = hitChunks.filter(doc => {
        let dDims = {};
        const stored = doc.metadata?.dimensions || {};
        if (stored.length || stored.width || stored.height) {
            dDims = stored;
        } else {
            try {
                const live = parseDimensions(doc.chunk_text || doc.search_blob || '');
                if (live && (live.L || live.W || live.H)) {
                    dDims = { length: live.L, width: live.W, height: live.H };
                }
            } catch (_) {}
        }

        const axisScores = specAxes.map(k => {
            const qVal = iDims[k];
            const dVal = axisMap[k].reduce((v, key) => v ?? dDims[key], undefined);
            return compareAxis(qVal, dVal);
        });

        // 3-axis: ALL axes within 35% AND at least 2 within 20%.
        // 1/2-axis: at least 1 axis within 20%.
        const goodAxes = axisScores.filter(s => s >= 0.5).length;
        const anyAxes  = axisScores.filter(s => s >  0).length;
        const passes = specAxes.length >= 3
            ? (anyAxes >= 3 && goodAxes >= 2)
            : goodAxes >= 1;
        if (!passes) return false;

        const avgScore = axisScores.reduce((s, v) => s + v, 0) / axisScores.length;
        let dimScore   = avgScore * 3.3;
        doc._dimAvgScore    = avgScore;
        doc._dimAxisCount   = specAxes.length;
        doc._dimMatchedAxes = axisScores.filter(s => s >= 0.7).length;
        if (axisScores.every(s => s >= 0.9)) dimScore += 2.0;
        else if (axisScores.some(s => s >= 0.7)) dimScore += 0.5;

        dimPassCache.set(String(doc._id), {
            dimScore,
            dimAvgScore:    avgScore,
            dimAxisCount:   specAxes.length,
            dimMatchedAxes: axisScores.filter(s => s >= 0.7).length
        });
        return true;
    });

    return { hitChunks: filtered, dimPassCache };
}

// Returns { chunks, isEmpty } — isEmpty:true signals zero validated documents (caller should return empty).
function applyAnyAxisFilter(hitChunks, intent) {
    if (!intent.singleDimSearch || !intent.singleDimValues || intent.singleDimValues.length === 0 || intent.dimensions) {
        return { chunks: hitChunks, isEmpty: false };
    }

    // Pass 1: per-chunk dimension check → collect validated document IDs and best score
    const dimValidDocIds = new Map();
    for (const doc of hitChunks) {
        const docKey = String(doc.document_id || doc.file_id || doc.file_name || '');
        if (!docKey) continue;

        let dDims = {};
        const storedA = doc.metadata?.dimensions || {};
        if (storedA.length || storedA.width || storedA.height) {
            dDims = storedA;
        } else {
            try {
                const live = parseDimensions(doc.chunk_text || doc.search_blob || '');
                if (live && (live.L || live.W || live.H)) {
                    dDims = { length: live.L, width: live.W, height: live.H };
                }
            } catch (_) {}
        }
        const storedAxes = [dDims.length, dDims.width, dDims.height].filter(v => v);

        // Raw-text fallback when no stored axis values
        if (storedAxes.length === 0) {
            const rawHay = (doc.chunk_text || doc.search_blob || '');
            const textHit = intent.singleDimValues.some(val => {
                const mmVal = Math.round(val * 1000);
                return new RegExp(`\\b${val}\\s*(?:m\\b|meter|metre)`, 'i').test(rawHay) ||
                       new RegExp(`\\b${mmVal}\\s*mm\\b`, 'i').test(rawHay);
            });
            if (textHit) {
                const prev = dimValidDocIds.get(docKey) || 0;
                if (0.25 > prev) dimValidDocIds.set(docKey, 0.25);
            }
            continue;
        }

        let bestScore = 0;
        for (const val of intent.singleDimValues) {
            for (const axisVal of storedAxes) {
                const pctDiff = Math.abs(axisVal - val) / val;
                const s = pctDiff < 0.02 ? 1.0 : pctDiff < 0.05 ? 0.9 :
                          pctDiff < 0.10 ? 0.75 : pctDiff < 0.20 ? 0.5 :
                          pctDiff < 0.35 ? 0.2 : 0.0;
                if (s > bestScore) bestScore = s;
            }
        }
        if (bestScore > 0) {
            const prev = dimValidDocIds.get(docKey) || 0;
            if (bestScore > prev) dimValidDocIds.set(docKey, bestScore);
        }
    }

    // SOFT GATE: when no chunk has the dimension stored, fall back to keyword-only
    // ranking IF the query has real keywords. Hard gate would discard valid text matches
    // (e.g. "scrubber chamber 10mm" → all scrubber-chamber docs filtered out just because
    // no chunk has 10mm as a stored axis, even though scrubber chamber spec docs exist).
    if (dimValidDocIds.size === 0) {
        const hasNonDimKeywords = (intent.productKeywords || [])
            .some(kw => !/^\d/.test(kw) && kw.length > 2);
        if (hasNonDimKeywords) {
            console.log('[DIM_ANY_AXIS_FILTER] 0 dim matches but query has keywords — keeping pool, will score as soft signal');
            return { chunks: hitChunks, isEmpty: false };
        }
        console.log('[DIM_ANY_AXIS_FILTER] 0 documents passed any-axis tolerance and no keywords — returning empty');
        return { chunks: [], isEmpty: true };
    }

    // When dimension matches exist, prefer them BUT keep keyword-only chunks too.
    // Validated-dim chunks get _anyAxisScore stamped; others stay unstamped (scored via fallback path).
    const filtered = hitChunks.filter(doc => {
        const docKey = String(doc.document_id || doc.file_id || doc.file_name || '');
        const score  = dimValidDocIds.get(docKey);
        if (score !== undefined) {
            doc._anyAxisScore = score;
            return true;
        }
        // Keep chunks WITHOUT a dim match only if they likely matched on keywords
        // (have non-empty chunk_text). They'll be scored via the isDimensionSearch path.
        const hasNonDimKeywords = (intent.productKeywords || [])
            .some(kw => !/^\d/.test(kw) && kw.length > 2);
        return hasNonDimKeywords && !!(doc.chunk_text || doc.search_blob);
    });

    console.log(`[DIM_ANY_AXIS_FILTER] ${filtered.length} chunks kept (${dimValidDocIds.size} dim-validated documents)`);
    return { chunks: filtered, isEmpty: false };
}

module.exports = { applyDimensionPreFilter, applyAnyAxisFilter };
