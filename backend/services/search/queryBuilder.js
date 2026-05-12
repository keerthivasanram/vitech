'use strict';

const { SEARCH_STOP_WORDS, buildFileTypeRegex } = require('./searchUtils');

function buildConditionGroups(params, intent) {
    const { client, companyType, project, fileType, year } = params;
    const clientFilter = client || companyType || '';
    const conditionGroups = [];

    if (intent.year) conditionGroups.push({ 'metadata.year': { $in: [Number(intent.year), String(intent.year)] } });
    if (intent.docType) conditionGroups.push({ 'metadata.doc_type': intent.docType });

    if (clientFilter) {
        const clientRe = new RegExp(clientFilter.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&'), 'i');
        conditionGroups.push({ $or: [
            { 'metadata.company': clientRe },
            { 'search_blob': clientRe },
            { 'file_name': clientRe }
        ]});
    }
    if (project) {
        const projectRe = new RegExp(project.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&'), 'i');
        conditionGroups.push({ $or: [
            { 'metadata.project_no': projectRe },
            { 'search_blob': projectRe },
            { 'file_name': projectRe }
        ]});
    }
    if (year && !intent.year) {
        const yearNum = Number(year);
        if (!isNaN(yearNum)) conditionGroups.push({ 'metadata.year': { $in: [yearNum, String(yearNum)] } });
    }
    const ftRegexChunk = buildFileTypeRegex(fileType);
    if (ftRegexChunk) conditionGroups.push({ 'file_name': ftRegexChunk });

    return conditionGroups;
}

function buildChunkDbQuery(conditionGroups, queryWords, intent, needsTextSearch) {
    const dbQuery = {};

    if (conditionGroups.length > 0) {
        dbQuery.$and = conditionGroups;
    }

    if (needsTextSearch) {
        let searchTerms = [...queryWords];
        // When a product was detected (e.g. "HOT AIR OVEN"), also search synonym words
        // so documents using "baking oven" or "curing oven" are still retrieved.
        if (intent.product && Array.isArray(intent.expandedKeywords) && intent.expandedKeywords.length > 0) {
            const synWords = intent.expandedKeywords
                .flatMap(k => k.toLowerCase().split(/\s+/))
                .filter(w => w.length >= 4 && !SEARCH_STOP_WORDS.has(w));
            searchTerms = [...new Set([...searchTerms, ...synWords])].slice(0, 25);
        }

        // Phrase search for multi-word products: MongoDB $text supports "quoted phrases"
        // which require words to be adjacent. Without this, "paint booth" is OR-logic and
        // matches any doc containing "paint" anywhere OR "booth" anywhere.
        const phraseTerms = [];
        if (intent.product && intent.product.trim().split(/\s+/).length > 1) {
            phraseTerms.push(`"${intent.product.toLowerCase()}"`);
        }
        // Build: "paint booth" paint booth synonym1 synonym2 ...
        // The phrase gates retrieval to adjacent occurrences; unquoted terms widen recall via synonyms.
        const finalSearch = [...phraseTerms, ...searchTerms].join(' ');
        dbQuery.$text = { $search: finalSearch };
    }

    return dbQuery;
}

function buildAssetQuery(params, intent) {
    const { client, companyType, project, fileType, query } = params;
    const clientFilter = client || companyType || '';
    const trimmedQuery = (query || '').trim();
    const assetQuery = {};
    const assetConditions = [];

    if (clientFilter) assetConditions.push({ 'metadata.client': new RegExp(clientFilter.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&'), 'i') });
    if (project) assetConditions.push({ 'metadata.project': new RegExp(project.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&'), 'i') });
    const ftRegexAsset = buildFileTypeRegex(fileType);
    if (ftRegexAsset) assetConditions.push({ 'fileName': ftRegexAsset });
    if (trimmedQuery && trimmedQuery !== '*') {
        assetQuery.$text = { $search: trimmedQuery };
    }
    if (assetConditions.length > 0) assetQuery.$and = assetConditions;

    return assetQuery;
}

function buildMetaQueryPromise(db, params, intent) {
    const { year, query } = params;
    const trimmedQuery = (query || '').trim();

    if (!year && (!trimmedQuery || trimmedQuery === '*')) return Promise.resolve([]);

    const metaConditions = [];
    if (intent.product) metaConditions.push({ productName: new RegExp(intent.product.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&'), 'i') });
    if (year) metaConditions.push({ year: String(year) });
    if (trimmedQuery && trimmedQuery !== '*') {
        const tokens = trimmedQuery.split(/\s+/).filter(w => w.length > 2);
        if (tokens.length > 0) {
            metaConditions.push({
                $or: tokens.flatMap(token => {
                    const re = new RegExp(`\\b${token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
                    return [{ clientName: re }, { projectName: re }, { productName: re }, { rawKeywords: re }, { keywords: re }];
                })
            });
        }
    }

    if (metaConditions.length === 0) return Promise.resolve([]);

    return db.collection('doc_metadata').find({ $and: metaConditions }).project({ originalId: 1 }).limit(200).toArray();
}

function buildDimQueryPromises(db, intent, trimmedQuery) {
    let dimRegexPromise = Promise.resolve([]);
    let dimStructuredPromise = Promise.resolve([]);
    let dimAnyAxisPromise = Promise.resolve([]);
    let structuredRowPromise = Promise.resolve([]);

    // Regex retrieval: all query numbers must co-occur in the same chunk
    if (intent.dimensions && (intent.isDimensionOnly || intent.isDimensionSearch)) {
        const meterScale = Object.values(intent.dimensions)
            .filter(v => v !== null && v !== undefined)
            .every(v => v < 10);
        const rawNums = (trimmedQuery.match(/\b\d+(?:\.\d+)?\b/g) || [])
            .filter(n => parseFloat(n) > (meterScale ? 0.1 : 10));
        if (rawNums.length >= 2) {
            const andConds = rawNums.map(num => ({
                $or: [
                    { search_blob: new RegExp(`(?<![0-9])${num}(?![0-9])`) },
                    { chunk_text:  new RegExp(`(?<![0-9])${num}(?![0-9])`) }
                ]
            }));
            dimRegexPromise = db.collection('chunks').find({ $and: andConds }).limit(200).toArray().catch(() => []);
        }
    }

    // Structured dimension retrieval via stored metadata.dimensions
    if (intent.dimensions) {
        const iDims = intent.dimensions;
        const structuredCond = {};
        const tol = 0.20;
        if (iDims.L != null) structuredCond['metadata.dimensions.length'] = { $gte: iDims.L * (1 - tol), $lte: iDims.L * (1 + tol) };
        if (iDims.W != null) structuredCond['metadata.dimensions.width']  = { $gte: iDims.W * (1 - tol), $lte: iDims.W * (1 + tol) };
        if (iDims.H != null) structuredCond['metadata.dimensions.height'] = { $gte: iDims.H * (1 - tol), $lte: iDims.H * (1 + tol) };
        if (Object.keys(structuredCond).length > 0) {
            dimStructuredPromise = db.collection('chunks').find(structuredCond).limit(300).toArray().catch(() => []);
        }
    }

    // Any-axis retrieval for single size hint queries (e.g. "10mm", "300mm").
    // Retrieves chunks via TWO routes:
    //  1) structured: stored metadata.dimensions.* within ±20% of the hint
    //  2) raw text:   chunk_text/search_blob mentions the value as "Nmm" or "N m"
    // Route 2 is critical for small mm values that are component sizes (10mm thickness,
    // 25mm pipe diameter) — these are never stored as bulk L/W/H but DO appear in text.
    if (intent.singleDimSearch && intent.singleDimValues && intent.singleDimValues.length > 0) {
        const tol = 0.20;
        const orConds = [];
        for (const val of intent.singleDimValues) {
            const lo = val * (1 - tol), hi = val * (1 + tol);
            // Structured-axis matches
            orConds.push({ 'metadata.dimensions.length': { $gte: lo, $lte: hi } });
            orConds.push({ 'metadata.dimensions.width':  { $gte: lo, $lte: hi } });
            orConds.push({ 'metadata.dimensions.height': { $gte: lo, $lte: hi } });
            // Text pattern matches: "10mm", "10 mm", "10-mm"
            const mmVal = Math.round(val * 1000);
            const mmRe  = new RegExp(`\\b${mmVal}\\s*-?\\s*mm\\b`, 'i');
            orConds.push({ chunk_text:  mmRe });
            orConds.push({ search_blob: mmRe });
            // Text pattern matches: "0.5 m", "0.5m", "0.5 meter"
            const mRe = new RegExp(`\\b${val}\\s*(?:m\\b|meter|metre)`, 'i');
            orConds.push({ chunk_text:  mRe });
            orConds.push({ search_blob: mRe });
        }
        dimAnyAxisPromise = db.collection('chunks').find({ $or: orConds }).limit(300).toArray().catch(() => []);
    }

    // Structured row query: label+value cross-reference for singleDimSearch
    if (intent.singleDimSearch && intent.singleDimValues?.length > 0) {
        const nonDimKws = (intent.productKeywords || []).filter(kw => !/^\d/.test(kw) && kw.length > 2);
        if (nonDimKws.length > 0) {
            const orConds = [];
            for (const kw of nonDimKws) {
                const kwRe = new RegExp(kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
                for (const val of intent.singleDimValues) {
                    const mmVal = Math.round(val * 1000);
                    const valRe = new RegExp(`(?:${val}\\s*(?:m\\b|meter|metre)|${mmVal}\\s*mm)`, 'i');
                    orConds.push({ structured_rows: { $elemMatch: { label: kwRe, value: valRe } } });
                }
            }
            if (orConds.length > 0) {
                structuredRowPromise = db.collection('chunks')
                    .find({ $or: orConds })
                    .project({ _id: 1, document_id: 1, file_id: 1, file_name: 1 })
                    .limit(50)
                    .toArray()
                    .catch(() => []);
            }
        }
    }

    return { dimRegexPromise, dimStructuredPromise, dimAnyAxisPromise, structuredRowPromise };
}

/**
 * Range query retrieval — for queries like "blower 5000-7000 cfm", retrieves
 * chunks where the unit token appears in chunk_text/search_blob. Numeric range
 * matching happens at scoring time. Without this, "5000-7000 cfm" is stripped
 * from the query, leaving only "blower" → retrieval pool too narrow.
 */
function buildRangeQueryPromise(db, intent) {
    if (!Array.isArray(intent.ranges) || intent.ranges.length === 0) return Promise.resolve([]);
    const orConds = [];
    for (const rg of intent.ranges) {
        if (!rg.unit) continue;
        const safeUnit = rg.unit.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const re = new RegExp(`\\b\\d+(?:\\.\\d+)?\\s*${safeUnit}\\b`, 'i');
        orConds.push({ chunk_text:  re });
        orConds.push({ search_blob: re });
    }
    if (orConds.length === 0) return Promise.resolve([]);
    return db.collection('chunks').find({ $or: orConds }).limit(200).toArray().catch(() => []);
}

/**
 * Generic structured-row LABEL search. For ANY query (not just singleDimSearch),
 * if the user's keyword happens to match a spec-table label (e.g. "airflow",
 * "power", "capacity", "diameter"), surface those documents.
 * Complements the singleDimSearch label+value pair search in buildDimQueryPromises.
 * Returns chunks projected to id + ownership fields for ranking-engine boost.
 */
function buildStructuredLabelQueryPromise(db, queryWords) {
    if (!queryWords || queryWords.length === 0) return Promise.resolve([]);
    const orConds = [];
    for (const w of queryWords) {
        if (!w || w.length < 3 || /^\d+$/.test(w)) continue; // skip short and pure-numeric
        const safe = w.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        // Plain substring (e.g. "capacity" in "Capacity")
        orConds.push({ structured_rows: { $elemMatch: { label: new RegExp(safe, 'i') } } });
        // Space-tolerant variant: "airflow" → matches "Air Flow", "Air-Flow", "AIR FLOW"
        // Only for words up to 12 chars to keep regex tractable.
        if (safe.length <= 12 && safe.length >= 4) {
            const flexible = safe.split('').join('[\\s\\-]?');
            orConds.push({ structured_rows: { $elemMatch: { label: new RegExp(flexible, 'i') } } });
        }
    }
    if (orConds.length === 0) return Promise.resolve([]);
    // Return FULL chunks so they can be merged into the scoring pool — without this,
    // a query for a spec-label-only term ("airflow") finds nothing because $text retrieved
    // 0 chunks and the label-match chunks were never scored.
    return db.collection('chunks')
        .find({ $or: orConds })
        .limit(100)
        .toArray()
        .catch(() => []);
}

/**
 * Substring/prefix retrieval for partial-word and as-you-type queries.
 * Example: "meccanotec" (partial) should still find "meccanotecnica" — MongoDB $text
 * search uses whole-word stemmed matching and can't catch this; regex substring can.
 *
 * Bounded cost: only fires for short queries (1–3 words, each ≥ 4 chars), limit 50.
 * Searches file_name (indexed, short) and search_blob (broader safety net).
 */
function buildPrefixQueryPromise(db, queryWords) {
    if (!queryWords || queryWords.length === 0 || queryWords.length > 3) return Promise.resolve([]);

    const orConds = [];
    for (const w of queryWords) {
        if (!w || w.length < 4) continue;
        const safe = w.toLowerCase().replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&');
        const re = new RegExp(safe, 'i'); // case-insensitive substring
        orConds.push({ file_name:   re });
        orConds.push({ search_blob: re });
    }
    if (orConds.length === 0) return Promise.resolve([]);

    return db.collection('chunks').find({ $or: orConds }).limit(50).toArray().catch(() => []);
}

module.exports = {
    buildConditionGroups,
    buildChunkDbQuery,
    buildAssetQuery,
    buildMetaQueryPromise,
    buildDimQueryPromises,
    buildPrefixQueryPromise,
    buildStructuredLabelQueryPromise,
    buildRangeQueryPromise
};
