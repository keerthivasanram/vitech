'use strict';

const { parseDimensions } = require('../dimensionExtractor');
const { compareAxis } = require('./searchUtils');

// Builds a regex that matches the queried dimensions as a literal continuous sequence in
// chunk text. Accepts axis labels in parens — "4m (L) X 4m (D) X 2.5m (H)" — and verbose
// units. This is the same pattern as chunkScorer.dimensionSequenceBonus but used here at
// PRE-FILTER time to rescue chunks whose stored metadata.dimensions was parsed wrong
// (e.g. SURIN chunk 2 has the literal phrase in its text but metadata captured a different
// dim from elsewhere in the same chunk).
function buildLiteralDimRegex(iDims) {
    const dims = ['L', 'W', 'H'].map(k => iDims[k]).filter(v => v != null);
    if (dims.length < 2) return null;
    const unitPart  = '\\s*(?:mm|cm|meters?|meter|m)?';
    const labelPart = '\\s*(?:\\(\\s*[lwhdLWHD]\\s*\\))?';
    const sep = '\\s*[x×X*]\\s*(?:\\(\\s*[lwhdLWHD]\\s*\\)\\s*)?';
    const mParts = dims.map(d => {
        const safe = String(d).replace(/\./g, '\\.');
        return `${safe}${unitPart}${labelPart}`;
    });
    const mmParts = dims.map(d => `${Math.round(d * 1000)}\\s*(?:mm)?${labelPart}`);
    return {
        meter:      new RegExp('(^|[^\\d.])' + mParts.join(sep), 'i'),
        millimeter: new RegExp('(^|[^\\d.])' + mmParts.join(sep), 'i')
    };
}

// Returns { hitChunks, dimPassCache } after filtering to only chunks that pass axis tolerance.
function applyDimensionPreFilter(hitChunks, intent) {
    if (!intent.dimensions) return { hitChunks, dimPassCache: new Map() };

    const iDims    = intent.dimensions;
    const specAxes = ['L', 'W', 'H'].filter(k => iDims[k] !== null && iDims[k] !== undefined);
    const axisMap  = { L: ['L', 'length'], W: ['W', 'width'], H: ['H', 'height'] };
    const dimPassCache = new Map();
    const literalRegex = buildLiteralDimRegex(iDims);
    const specPhrases = Array.isArray(intent.specPhrases)
        ? intent.specPhrases.filter(p => p && p.length >= 3).map(p => p.toLowerCase())
        : [];

    const filtered = hitChunks.filter(doc => {
        // Rescue path: chunk_text or structured_rows literally contains the queried dim
        // sequence (e.g. "4m (L) X 4m (D) X 2.5m (H)"). This catches files where the dim
        // parser stored a different value from the same chunk (multiple dims in one chunk).
        // We give such chunks a near-perfect dim_score and bypass the tolerance check.
        if (literalRegex) {
            const chunkText = (doc.chunk_text || '').toLowerCase();
            const srText = Array.isArray(doc.structured_rows)
                ? doc.structured_rows.map(r => `${r.label||''} ${r.value||''}`).join(' ').toLowerCase()
                : '';
            const haystack = chunkText + ' ' + srText;
            if (literalRegex.meter.test(haystack) || literalRegex.millimeter.test(haystack)) {
                console.log(`[DIM_LITERAL_RESCUE] ${doc.file_name} chunk ${doc.chunk_index} — literal dim sequence found`);
                doc._dimAvgScore    = 1.0;
                doc._dimAxisCount   = specAxes.length;
                doc._dimMatchedAxes = specAxes.length;
                dimPassCache.set(String(doc._id), {
                    dimScore: 3.3 + 2.5,    // avg(1.0)*3.3 + literal-match bonus 2.5 = 5.8 (beats partial-match files)
                    dimAvgScore:    1.0,
                    dimAxisCount:   specAxes.length,
                    dimMatchedAxes: specAxes.length
                });
                return true;
            }
        }

        let dDims = {};
        const stored = doc.metadata?.dimensions || {};
        if (stored.length || stored.width || stored.height) {
            dDims = stored;
        } else if (doc.dim_index && (
            (Array.isArray(doc.dim_index.length_mm) && doc.dim_index.length_mm.length) ||
            (Array.isArray(doc.dim_index.width_mm)  && doc.dim_index.width_mm.length) ||
            (Array.isArray(doc.dim_index.height_mm) && doc.dim_index.height_mm.length)
        )) {
            // Phase-2 fall-back — chunk has v2-extracted dim_index but legacy triple is empty.
            // Pick the value closest to the query for each axis (a chunk can carry multiple
            // values per axis if multiple dims of the same role appear in the text).
            const closest = (arr, q) => {
                if (!Array.isArray(arr) || arr.length === 0 || q == null) return undefined;
                return arr.reduce((b, v) => Math.abs(v - q * 1000) < Math.abs(b - q * 1000) ? v : b, arr[0]) / 1000;
            };
            dDims = {
                length: closest(doc.dim_index.length_mm, iDims.L),
                width:  closest(doc.dim_index.width_mm,  iDims.W),
                height: closest(doc.dim_index.height_mm, iDims.H)
            };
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
        if (!passes) {
            // Spec-phrase rescue: chunk contains the user's residual spec phrase or modifier
            // (e.g. "dry type", "water wall"). The sub-variant signal keeps the chunk in the
            // pool so the variety file isn't dropped, but with a LOW dim score so true dim
            // matches (computed above) still rank first. Runs ONLY after the tolerance check
            // fails — never overwrites a strong axis match with this baseline.
            if (specPhrases.length > 0) {
                const chunkText = (doc.chunk_text || '').toLowerCase();
                const fileName  = (doc.file_name  || '').toLowerCase();
                const srText = Array.isArray(doc.structured_rows)
                    ? doc.structured_rows.map(r => `${r.label||''} ${r.value||''}`).join(' ').toLowerCase()
                    : '';
                const hay = chunkText + ' ' + fileName + ' ' + srText;
                if (specPhrases.some(p => hay.includes(p))) {
                    console.log(`[SPEC_PHRASE_RESCUE] ${doc.file_name} chunk ${doc.chunk_index} — phrase "${specPhrases[0]}" found, axis fail bypassed`);
                    doc._dimAvgScore    = 0.3;
                    doc._dimAxisCount   = specAxes.length;
                    doc._dimMatchedAxes = 0;
                    dimPassCache.set(String(doc._id), {
                        dimScore:       1.0,
                        dimAvgScore:    0.3,
                        dimAxisCount:   specAxes.length,
                        dimMatchedAxes: 0
                    });
                    return true;
                }
            }
            return false;
        }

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
        } else if (doc.dim_index && (
            (Array.isArray(doc.dim_index.length_mm) && doc.dim_index.length_mm.length) ||
            (Array.isArray(doc.dim_index.width_mm)  && doc.dim_index.width_mm.length) ||
            (Array.isArray(doc.dim_index.height_mm) && doc.dim_index.height_mm.length)
        )) {
            // Phase-2 fall-back — use v2 dim_index values when legacy triple is empty.
            const firstOrUndef = arr => Array.isArray(arr) && arr.length ? arr[0] / 1000 : undefined;
            dDims = {
                length: firstOrUndef(doc.dim_index.length_mm),
                width:  firstOrUndef(doc.dim_index.width_mm),
                height: firstOrUndef(doc.dim_index.height_mm)
            };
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
    const specPhrasesAny = Array.isArray(intent.specPhrases)
        ? intent.specPhrases.filter(p => p && p.length >= 3).map(p => p.toLowerCase())
        : [];
    const filtered = hitChunks.filter(doc => {
        const docKey = String(doc.document_id || doc.file_id || doc.file_name || '');
        const score  = dimValidDocIds.get(docKey);
        if (score !== undefined) {
            doc._anyAxisScore = score;
            return true;
        }
        // Spec-phrase rescue — keep chunks containing the user's sub-variant phrase even when
        // they don't have a stored dim match. Tagged with a weak _anyAxisScore so the variant
        // file survives any dim-priority sorting; spec-phrase gate filters the rest.
        if (specPhrasesAny.length > 0) {
            const hay = ((doc.chunk_text || '') + ' ' + (doc.file_name || '')).toLowerCase();
            const sr = Array.isArray(doc.structured_rows)
                ? doc.structured_rows.map(r => `${r.label||''} ${r.value||''}`).join(' ').toLowerCase()
                : '';
            if (specPhrasesAny.some(p => (hay + ' ' + sr).includes(p))) {
                doc._anyAxisScore = 0.25;
                return true;
            }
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

module.exports = { applyDimensionPreFilter, applyAnyAxisFilter, buildLiteralDimRegex };
