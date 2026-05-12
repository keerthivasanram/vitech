'use strict';

const { getDb } = require('../../db');
const RankingEngine = require('./RankingEngine');
const axios = require('axios');

const { PYTHON_SEARCH_URL, SEARCH_STOP_WORDS } = require('./searchUtils');
const { buildConditionGroups, buildChunkDbQuery, buildAssetQuery, buildMetaQueryPromise, buildDimQueryPromises, buildPrefixQueryPromise, buildStructuredLabelQueryPromise, buildRangeQueryPromise } = require('./queryBuilder');
const { applyDimensionPreFilter, applyAnyAxisFilter } = require('./dimensionFilter');
const { scoreChunks } = require('./chunkScorer');
const { mapResults } = require('./resultMapper');

class SearchOrchestrator {

    static async executeSearch(params, intent) {
        const { query, limit, offset, client, companyType, project, fileType, year } = params;
        const clientFilter = client || companyType || '';
        const db = getDb();
        const { getConfig } = require('../../utils/config');
        const config    = await getConfig();
        const topK      = parseInt(config.search_top_k) || 20;
        const doKeyword  = config.search_keyword_enabled !== 'false';
        const doSemantic = config.search_semantic_enabled !== 'false';
        let limitInt     = Number(limit) || topK;
        const offsetInt  = Number(offset) || 0;
        const trimmedQuery = (query || '').trim();
        const requestStart = Date.now();

        console.log(`[INTENT_DETECTED] Product: ${intent.product} | Company: ${intent.company} | Year: ${intent.year} | DocType: ${intent.docType} | isDimensionOnly: ${intent.isDimensionOnly}`);

        const queryWords = (trimmedQuery && trimmedQuery !== '*')
            ? trimmedQuery.split(/\s+/).filter(w => w && !SEARCH_STOP_WORDS.has(w.toLowerCase()))
            : [];

        // How many axes the user actually specified — drives dynamic caps and score-gap clipping
        const specifiedAxes = intent.dimensions
            ? ['L', 'W', 'H'].filter(k => intent.dimensions[k] !== null && intent.dimensions[k] !== undefined).length
            : 0;

        // Dynamic result cap
        if (intent.isFormulaDimSearch && !intent.dimensions && !intent.singleDimSearch) limitInt = 5;
        else if (intent.singleDimSearch)                                                 limitInt = 5;
        else if (specifiedAxes === 1)                                                    limitInt = 5;
        else if (specifiedAxes === 2)                                                    limitInt = 8;
        else if (queryWords.length >= 3 && !intent.isDimensionSearch)                   limitInt = 10;
        else                                                                             limitInt = 20;

        // Build all MongoDB queries
        const conditionGroups = buildConditionGroups(params, intent);

        const hasSingleDimKeywords = intent.singleDimSearch &&
            (intent.productKeywords || []).some(kw => !/^\d/.test(kw));
        const needsTextSearch = queryWords.length > 0 && (
            !intent.isDimensionSearch ||
            (intent.isFormulaDimSearch && !intent.dimensions && !intent.singleDimSearch) ||
            hasSingleDimKeywords
        );

        const dbQuery     = buildChunkDbQuery(conditionGroups, queryWords, intent, needsTextSearch);
        const assetQuery  = buildAssetQuery(params, intent);
        const metaQueryPromise = buildMetaQueryPromise(db, params, intent);
        const { dimRegexPromise, dimStructuredPromise, dimAnyAxisPromise, structuredRowPromise } =
            buildDimQueryPromises(db, intent, trimmedQuery);

        // Prefix/substring fallback for partial-word and as-you-type queries
        // (e.g. "meccanotec" → matches docs containing "meccanotecnica" that $text misses).
        const prefixPromise = buildPrefixQueryPromise(db, queryWords);

        // Structured-row LABEL search — boost docs whose spec table has a matching label
        // (e.g. query "airflow" → finds docs where "Airflow" / "Air Flow" is a spec row).
        const structuredLabelPromise = buildStructuredLabelQueryPromise(db, queryWords);

        // Range query retrieval — for "blower 5000-7000 cfm" type queries.
        // Retrieves chunks containing any value+unit pattern; numeric-range filtering happens at scoring time.
        const rangePromise = buildRangeQueryPromise(db, intent);

        // Vector search (runs in parallel)
        const vectorQueryPromise = (doSemantic && trimmedQuery && trimmedQuery !== '*')
            ? axios.get(PYTHON_SEARCH_URL, { params: { q: trimmedQuery, limit: 20 }, timeout: 3000 })
                .catch(e => { console.log('[VECTOR_OFFLINE]', e.message); return { data: { results: [] } }; })
            : Promise.resolve({ data: { results: [] } });

        const chunkQueryPromise = doKeyword
            ? db.collection('chunks')
                .find(dbQuery)
                .sort(dbQuery.$text ? { score: { $meta: 'textScore' } } : {})
                .limit(Math.max(topK * 15, 500))
                .toArray()
            : Promise.resolve([]);

        const assetQueryPromise = (!intent.isDimensionOnly && !intent.dimensions && !intent.singleDimSearch && doKeyword)
            ? db.collection('assets').find(assetQuery).limit(100).toArray()
            : Promise.resolve([]);

        let metadataMatchedIds = null;
        let hitChunks = [];
        let hitAssets = [];
        let vectorHits = [];
        let structuredRowDocIds = new Set();
        let structuredLabelDocIds = new Set();
        let rrfKeywordRank = new Map();   // file_name → rank index (0 = best in keyword retrieval)
        let rrfVectorRank  = new Map();   // file_name → rank index (0 = best in vector retrieval)

        try {
            const [metaHits, chunks, assets, vectorRes, dimRegexChunks, dimStructuredChunks, dimAnyAxisChunks, structuredRowChunks, prefixChunks, structuredLabelChunks, rangeChunks] = await Promise.all([
                metaQueryPromise, chunkQueryPromise, assetQueryPromise, vectorQueryPromise,
                dimRegexPromise, dimStructuredPromise, dimAnyAxisPromise, structuredRowPromise,
                prefixPromise, structuredLabelPromise, rangePromise
            ]);

            if (metaHits.length > 0) metadataMatchedIds = new Set(metaHits.map(h => h.originalId));
            hitChunks = chunks;

            if (dimRegexChunks.length > 0) {
                const seen = new Set(hitChunks.map(c => String(c._id)));
                for (const c of dimRegexChunks) { if (!seen.has(String(c._id))) hitChunks.push(c); }
                console.log(`[DIM_REGEX] ${dimRegexChunks.length} dimension-specific chunks merged, total pool: ${hitChunks.length}`);
            }
            if (dimStructuredChunks.length > 0) {
                const seen = new Set(hitChunks.map(c => String(c._id)));
                for (const c of dimStructuredChunks) { if (!seen.has(String(c._id))) hitChunks.push(c); }
                console.log(`[DIM_STRUCTURED] ${dimStructuredChunks.length} structured-dim chunks merged, total pool: ${hitChunks.length}`);
            }
            if (dimAnyAxisChunks.length > 0) {
                const seen = new Set(hitChunks.map(c => String(c._id)));
                for (const c of dimAnyAxisChunks) { if (!seen.has(String(c._id))) hitChunks.push(c); }
                console.log(`[DIM_ANY_AXIS] ${dimAnyAxisChunks.length} any-axis dim chunks merged, pool: ${hitChunks.length}`);
            }
            if (prefixChunks.length > 0) {
                const seen = new Set(hitChunks.map(c => String(c._id)));
                for (const c of prefixChunks) { if (!seen.has(String(c._id))) hitChunks.push(c); }
                console.log(`[PREFIX_MATCH] ${prefixChunks.length} chunks merged via prefix/substring fallback`);
            }
            if (rangeChunks && rangeChunks.length > 0) {
                const seen = new Set(hitChunks.map(c => String(c._id)));
                let merged = 0;
                for (const c of rangeChunks) { if (!seen.has(String(c._id))) { hitChunks.push(c); merged++; } }
                console.log(`[RANGE_RETRIEVAL] ${rangeChunks.length} unit-matching chunks (+${merged} new to pool)`);
            }
            console.log(`[SEARCH_POOL] text=${chunks.length} regex=${dimRegexChunks.length} structured=${dimStructuredChunks.length} anyAxis=${dimAnyAxisChunks?.length || 0} prefix=${prefixChunks?.length || 0} pool=${hitChunks.length}`);

            if (structuredRowChunks.length > 0) {
                for (const c of structuredRowChunks) {
                    const docKey = String(c.document_id || c.file_id || c.file_name || '');
                    if (docKey) structuredRowDocIds.add(docKey);
                }
                console.log(`[STRUCT_ROW] ${structuredRowChunks.length} row-matched chunks → ${structuredRowDocIds.size} documents`);
            }
            // Label-only matches (e.g. query "airflow" hits a spec row labeled "Air Flow").
            // Tracked SEPARATELY from structuredRowDocIds so the scorer can apply a weaker boost
            // (label match alone is a moderate signal; label+value match is the strong one).
            // Also MERGE these chunks into the scoring pool — without this, a query for a spec-
            // label-only term finds nothing because $text returned 0 and the chunks were unseen.
            if (structuredLabelChunks.length > 0) {
                const seen = new Set(hitChunks.map(c => String(c._id)));
                let merged = 0;
                for (const c of structuredLabelChunks) {
                    const docKey = String(c.document_id || c.file_id || c.file_name || '');
                    if (docKey) structuredLabelDocIds.add(docKey);
                    if (!seen.has(String(c._id))) { hitChunks.push(c); merged++; }
                }
                console.log(`[STRUCT_LABEL] ${structuredLabelChunks.length} label-matched chunks (+${merged} new to pool) → ${structuredLabelDocIds.size} documents`);
            }

            hitAssets  = assets;
            vectorHits = vectorRes?.data?.results || [];
            if (vectorHits.length > 0)
                console.log(`[VECTOR_HITS] ${vectorHits.length} results, top score: ${(vectorHits[0]?.score || 0).toFixed(3)}`);

            // Reciprocal Rank Fusion (RRF) — build per-document rank maps for keyword and vector sources.
            // Documents that rank high in BOTH retrievers get a cross-method confidence boost in scoring.
            chunks.forEach((c, i) => {
                const k = c.file_name;
                if (k && !rrfKeywordRank.has(k)) rrfKeywordRank.set(k, i);
            });
            vectorHits.forEach((v, i) => {
                const k = v.file || v.file_name;
                if (k && !rrfVectorRank.has(k)) rrfVectorRank.set(k, i);
            });
        } catch (e) {
            console.error('[SEARCH_DB_ERROR]', e.message);
        }

        const ranking = new RankingEngine();

        // Integrate vector search hits
        if (vectorHits.length > 0) {
            vectorHits.forEach(hit => {
                const vecScore = (hit.score || 0) * 15;
                const hitId    = hit.file_id || hit.file || '';
                ranking._addOrUpdateHit(hitId, {
                    _id: hitId, original_id: hitId, file_name: hit.file || '',
                    chunk_text: hit.text || '', search_blob: hit.text || '', metadata: {},
                    wordCoverageRatio: 0, matchCount: 0, totalKeywords: 0,
                    debug_info: { type: 'semantic', vector_score: parseFloat((hit.score || 0).toFixed(3)) }
                }, vecScore, hit.text || '');
            });
        }

        // Score assets
        if (!intent.isDimensionOnly && !intent.dimensions && !intent.singleDimSearch && doKeyword && hitAssets.length > 0) {
            hitAssets.forEach(asset => {
                const assetBlob      = (asset.search_blob || asset.fileName || '').toLowerCase();
                const assetQueryWords = trimmedQuery.toLowerCase().split(/\s+/).filter(Boolean);
                const matched         = assetQueryWords.filter(w => w.length > 1 && assetBlob.includes(w));

                if (trimmedQuery && trimmedQuery !== '*') {
                    const textWords = assetQueryWords.filter(w => w.length > 1 && !/^\d/.test(w));
                    if (textWords.length >= 1) {
                        if (!textWords.every(w => assetBlob.includes(w))) return;
                    } else if (matched.length === 0) {
                        return;
                    }
                }
                if (intent.isDimensionSearch && !intent.dimensions) {
                    const nonDimKeywords = (intent.productKeywords || []).filter(kw => !/^\d/.test(kw));
                    if (nonDimKeywords.length > 0 && !nonDimKeywords.some(kw => assetBlob.includes(kw.toLowerCase()))) return;
                }

                let keywordScore = 5;
                if (trimmedQuery && trimmedQuery !== '*' && matched.length > 0) {
                    keywordScore = matched.length === assetQueryWords.length ? 20
                        : 10 + (matched.length / assetQueryWords.length) * 8;
                }
                ranking._addOrUpdateHit(String(asset._id), {
                    _id: String(asset._id), original_id: asset.originalId || String(asset._id),
                    isAsset: true, name: asset.fileName, path: asset.filePath || asset.fileName,
                    date: asset.metadata?.uploadedAt || 'Recent', client: asset.metadata?.client || 'Unknown',
                    project: asset.metadata?.project || 'General', tags: ['Asset', asset.type],
                    chunk_text: asset.metadata?.description || `Asset file of type ${asset.type}`,
                    debug_info: { score: keywordScore, type: 'asset' }
                }, keywordScore, `Asset file of type ${asset.type}`);
            });
        }

        // Last-resort fallback: pool is empty for a dimension query — fetch all dimension-bearing chunks
        if (hitChunks.length === 0 && (intent.dimensions || intent.singleDimSearch)) {
            console.log('[DIM_FALLBACK] Pool empty — fetching hasDimensions:true chunks');
            try {
                hitChunks = await db.collection('chunks').find({ hasDimensions: true }).limit(500).toArray();
                console.log(`[DIM_FALLBACK] Got ${hitChunks.length} hasDimensions chunks`);
            } catch (e) {
                console.error('[DIM_FALLBACK_ERROR]', e.message);
            }
        }

        // Phase 1: Dimension pre-filter (3-axis L/W/H queries)
        let dimPassCache = new Map();
        if (intent.dimensions) {
            const preFilterPool = hitChunks.slice(); // keep a copy for keyword fallback
            const result = applyDimensionPreFilter(hitChunks, intent);
            hitChunks    = result.hitChunks;
            dimPassCache = result.dimPassCache;
            if (hitChunks.length === 0) {
                // Soft fallback: if dim pre-filter empties the pool but the query has real keywords
                // (e.g. "paint booth 4m x 4m x 2.5m" → no exact-dim match, but "paint booth" docs exist),
                // keep the pre-filter pool and demote intent to non-dim so they get keyword-scored.
                const hasKeywords = (intent.productKeywords || []).some(kw => !/^\d/.test(kw) && kw.length > 2)
                    || (intent.product && intent.product.length > 2);
                if (hasKeywords && preFilterPool.length > 0) {
                    console.log(`[DIM_PREFILTER] 0 chunks passed tolerance — falling back to keyword scoring on ${preFilterPool.length} pool`);
                    hitChunks = preFilterPool;
                    intent.dimensions = null;          // demote to keyword-led path
                    intent.isDimensionSearch = false;
                } else {
                    console.log('[DIM_PREFILTER] 0 chunks passed dimension tolerance — returning empty');
                    return { results: [], total: 0, query: trimmedQuery, intent, service_status: 'ok' };
                }
            } else {
                console.log(`[DIM_PREFILTER] ${hitChunks.length} chunks passed dimension tolerance`);
            }
        }

        // Phase 2: Any-axis filter (single size hint queries)
        if (intent.singleDimSearch && intent.singleDimValues && intent.singleDimValues.length > 0 && !intent.dimensions) {
            const { chunks, isEmpty } = applyAnyAxisFilter(hitChunks, intent);
            if (isEmpty) return { results: [], total: 0, query: trimmedQuery, intent, service_status: 'ok' };
            hitChunks = chunks;
        }

        // Phase 3: Score chunks and add to ranking engine
        scoreChunks({ hitChunks, intent, queryWords, trimmedQuery, metadataMatchedIds, structuredRowDocIds, structuredLabelDocIds, rrfKeywordRank, rrfVectorRank, dimPassCache, db, ranking });

        // Compute facet counts on the candidate chunk pool BEFORE pagination.
        // One unique document per file_name; counts per company/year/extension.
        const facetSeen = new Set();
        const facets = { client: {}, year: {}, fileType: {} };
        for (const c of hitChunks) {
            const fn = c.file_name;
            if (!fn || facetSeen.has(fn)) continue;
            facetSeen.add(fn);
            const co = c.metadata?.company;
            const yr = c.metadata?.year;
            const ext = (fn.split('.').pop() || '').toLowerCase();
            if (co)  facets.client[co]   = (facets.client[co]   || 0) + 1;
            if (yr)  facets.year[String(yr)] = (facets.year[String(yr)] || 0) + 1;
            if (ext) facets.fileType[ext] = (facets.fileType[ext] || 0) + 1;
        }

        // Phase 4: Map, sort, post-filter and clip results
        const paginated = ranking.getPaginatedResults(offsetInt, limitInt);
        const { finalMapped, serviceStatus, noResults } = await mapResults({
            paginated, intent,
            params: { clientFilter, project, fileType, sortBy: params.sortBy },
            queryWords, db, vectorHits, specifiedAxes
        });

        if (noResults) {
            console.log('[PIPELINE_DONE] No results found matching specifications.');
            return { results: [], intent, service_status: serviceStatus };
        }

        console.log(`[PIPELINE_DONE] Returned ${finalMapped.length} results | Duration: ${Date.now() - requestStart}ms`);
        return { results: finalMapped, intent, service_status: serviceStatus, facets };
    }
}

module.exports = SearchOrchestrator;
