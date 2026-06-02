'use strict';

const { SEARCH_STOP_WORDS, buildFileTypeRegex } = require('./searchUtils');

function buildConditionGroups(params, intent) {
    const { fileType, fileNameAllowlist } = params;
    const conditionGroups = [];

    // Intent-extracted year/docType still useful — these were parsed from query syntax,
    // not arbitrary text occurrences, so they're reliable signals.
    if (intent.year) conditionGroups.push({ 'metadata.year': { $in: [Number(intent.year), String(intent.year)] } });
    if (intent.docType) conditionGroups.push({ 'metadata.doc_type': intent.docType });

    // User-facing facet filters (client/project/year/product/keyword) are resolved upstream
    // through doc_metadata into a strict fileName allowlist. Apply it here as a hard $in
    // constraint so the chunk retrieval is bounded to exactly the user-entered metadata match —
    // never leaking through extracted text values.
    if (fileNameAllowlist instanceof Set && fileNameAllowlist.size > 0) {
        conditionGroups.push({ file_name: { $in: [...fileNameAllowlist] } });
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
        // Phrase-quote any sub-type modifiers (e.g. "dry type", "stainless steel") so MongoDB
        // BM25 rewards chunks where the modifier appears as adjacent words, not scattered.
        if (Array.isArray(intent.modifiers) && intent.modifiers.length > 0) {
            for (const mod of intent.modifiers) {
                phraseTerms.push(`"${mod.toLowerCase()}"`);
            }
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
    let dimPhase2Promise = Promise.resolve([]);

    // Regex retrieval: all query numbers must co-occur in the same chunk.
    // The literal-sequence sub-query (built with the dimensionFilter regex helper) GUARANTEES
    // that chunks containing the exact "4m (L) X 4m (D) X 2.5m (H)" phrase get retrieved —
    // even when the per-number AND would otherwise let those chunks slip outside the limit.
    if (intent.dimensions && (intent.isDimensionOnly || intent.isDimensionSearch)) {
        const meterScale = Object.values(intent.dimensions)
            .filter(v => v !== null && v !== undefined)
            .every(v => v < 10);
        const rawNums = (trimmedQuery.match(/\b\d+(?:\.\d+)?\b/g) || [])
            .filter(n => parseFloat(n) > (meterScale ? 0.1 : 10));

        const orConds = [];

        // Path A — literal dim sequence (highest-precision retrieval; e.g. "4m (L) X 4m (D) X 2.5m (H)")
        try {
            const { buildLiteralDimRegex } = require('./dimensionFilter');
            const lit = buildLiteralDimRegex(intent.dimensions);
            if (lit) {
                orConds.push({ chunk_text: lit.meter });
                orConds.push({ chunk_text: lit.millimeter });
                orConds.push({ search_blob: lit.meter });
                orConds.push({ search_blob: lit.millimeter });
            }
        } catch (_) {}

        // Path B — all dim NUMBERS co-occur in the chunk (broader, original retrieval)
        if (rawNums.length >= 2) {
            const andConds = rawNums.map(num => ({
                $or: [
                    { search_blob: new RegExp(`(?<![0-9])${num}(?![0-9])`) },
                    { chunk_text:  new RegExp(`(?<![0-9])${num}(?![0-9])`) }
                ]
            }));
            orConds.push({ $and: andConds });
        }

        if (orConds.length > 0) {
            dimRegexPromise = db.collection('chunks').find({ $or: orConds }).limit(300).toArray().catch(() => []);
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

        // Phase 2 retrieval — query the flat indexed dim_index.{role}_mm fields (mm units).
        // These are the new schema's per-axis indexed arrays (Phase 2 plan), populated by
        // both fileProcessor.js and backfill_dim_v2.js. Each axis is its own sparse index,
        // so range queries are O(log N). This catches chunks where the v2 extractor captured
        // a single axis (e.g. "Width: 5m") that the legacy metadata.dimensions triple missed.
        const phase2OrConds = [];
        if (iDims.L != null) phase2OrConds.push({ 'dim_index.length_mm': { $gte: iDims.L * 1000 * (1 - tol), $lte: iDims.L * 1000 * (1 + tol) } });
        if (iDims.W != null) phase2OrConds.push({ 'dim_index.width_mm':  { $gte: iDims.W * 1000 * (1 - tol), $lte: iDims.W * 1000 * (1 + tol) } });
        if (iDims.H != null) phase2OrConds.push({ 'dim_index.height_mm': { $gte: iDims.H * 1000 * (1 - tol), $lte: iDims.H * 1000 * (1 + tol) } });
        if (phase2OrConds.length > 0) {
            dimPhase2Promise = db.collection('chunks').find({ $or: phase2OrConds }).limit(300).toArray().catch(() => []);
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

    return { dimRegexPromise, dimStructuredPromise, dimAnyAxisPromise, structuredRowPromise, dimPhase2Promise };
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

/**
 * Root-anchor retrieval — fetches chunks where the root keyword (or any of its
 * synonyms) appears as a whole word in chunk_text, file_name, or search_blob.
 * Runs in parallel with the existing retrievers and guarantees root-bearing
 * docs always enter the candidate pool even when $text whole-word search misses
 * them or when other retrievers narrow on dimensions/metadata.
 */
function buildRootAnchorPromise(db, intent) {
    if (!intent || !intent.root || !intent.root.word) return Promise.resolve([]);

    const terms = [intent.root.word, ...(intent.root.synonyms || [])]
        .map(t => String(t).toLowerCase().trim())
        .filter(t => t.length >= 3);
    if (terms.length === 0) return Promise.resolve([]);

    const orConds = [];
    for (const t of terms) {
        const safe = t.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&');
        const re = new RegExp('\\b' + safe + '\\b', 'i');
        orConds.push({ chunk_text: re });
        orConds.push({ file_name:  re });
        orConds.push({ search_blob: re });
    }

    return db.collection('chunks').find({ $or: orConds }).limit(150).toArray().catch(() => []);
}

/**
 * Resolves user-facing filter values (client / project / year / product / keyword) through the
 * doc_metadata collection — the user-entered source of truth — to a concrete list of fileNames.
 *
 * This guarantees that clicking "ELGI" returns ONLY files explicitly tagged with clientName=ELGI,
 * not files where "ELGI" happens to appear in extracted document text. Facets and filters both
 * become strict on user intent, which is the prerequisite for scaling to 300 GB+ corpora.
 *
 * Returns { fileNames: string[] } when at least one filter is active, or null when no filter was passed.
 * An empty fileNames array means the filter matched zero files (caller should short-circuit).
 */
/**
 * Resolves residual spec phrases (e.g. "water wall", "dry type", "carbon chamber") against
 * user-entered doc_metadata fields — productName, projectName, keywords, rawKeywords, clientName.
 *
 * Returns a Set of fileNames whose metadata contains ANY of the phrases or any individual
 * phrase token (length ≥ 3). This is the user's authoritative variety labelling — when the
 * user types "water wall paint booth", files tagged productName="WATER WALL PAINT BOOTH" or
 * with "water wall" in keywords must rank top, regardless of what's in extracted chunk text.
 *
 * Returns an empty Set when no metadata-tagged file matches (caller falls back to chunk-text).
 */
async function resolveSpecPhraseMetadata(db, specPhrases) {
    if (!Array.isArray(specPhrases) || specPhrases.length === 0) return new Set();
    const esc = s => String(s).replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&');

    const orClauses = [];
    for (const raw of specPhrases) {
        const phrase = String(raw || '').toLowerCase().trim();
        if (!phrase || phrase.length < 3) continue;
        // Full-phrase substring match (e.g. "water wall" in productName)
        const phraseRe = new RegExp(esc(phrase), 'i');
        orClauses.push({ productName: phraseRe }, { projectName: phraseRe }, { clientName: phraseRe });
        orClauses.push({ keywords:    { $elemMatch: { $regex: esc(phrase), $options: 'i' } } });
        orClauses.push({ rawKeywords: phraseRe });

        // Per-token match — "water wall" → also match files where productName contains
        // "water" OR "wall" individually (catches variants like "water curtain", "wall booth").
        const tokens = phrase.split(/\s+/).filter(t => t.length >= 3);
        for (const tok of tokens) {
            const tokRe = new RegExp(`\\b${esc(tok)}\\b`, 'i');
            orClauses.push({ productName: tokRe }, { projectName: tokRe });
            orClauses.push({ keywords: { $elemMatch: { $regex: `\\b${esc(tok)}\\b`, $options: 'i' } } });
        }
    }
    if (orClauses.length === 0) return new Set();

    const docs = await db.collection('doc_metadata')
        .find({ $or: orClauses })
        .project({ fileName: 1 })
        .toArray()
        .catch(() => []);
    return new Set(docs.map(d => d.fileName).filter(Boolean));
}

async function resolveMetadataFilter(db, params) {
    const { client, project, year, product, keyword } = params;
    const esc = s => String(s).replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&');

    const md = {};
    if (client)  md.clientName  = new RegExp(esc(client), 'i');
    if (project) md.projectName = new RegExp(esc(project), 'i');
    if (year)    md.year        = String(year);
    if (product) md.productName = new RegExp(esc(product), 'i');
    if (keyword) md.keywords    = { $in: [new RegExp(`^${esc(keyword)}$`, 'i')] };

    if (Object.keys(md).length === 0) return null;

    const docs = await db.collection('doc_metadata')
        .find(md)
        .project({ fileName: 1 })
        .toArray()
        .catch(() => []);
    return { fileNames: docs.map(d => d.fileName).filter(Boolean) };
}

module.exports = {
    buildConditionGroups,
    buildChunkDbQuery,
    buildAssetQuery,
    buildMetaQueryPromise,
    buildDimQueryPromises,
    buildPrefixQueryPromise,
    buildStructuredLabelQueryPromise,
    buildRangeQueryPromise,
    buildRootAnchorPromise,
    resolveMetadataFilter,
    resolveSpecPhraseMetadata
};
