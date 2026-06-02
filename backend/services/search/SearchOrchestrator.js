'use strict';

const { getDb } = require('../../db');
const RankingEngine = require('./RankingEngine');
const axios = require('axios');

const { PYTHON_SEARCH_URL, SEARCH_STOP_WORDS } = require('./searchUtils');
const { buildConditionGroups, buildChunkDbQuery, buildAssetQuery, buildMetaQueryPromise, buildDimQueryPromises, buildPrefixQueryPromise, buildStructuredLabelQueryPromise, buildRangeQueryPromise, buildRootAnchorPromise, resolveMetadataFilter, resolveSpecPhraseMetadata } = require('./queryBuilder');
const { applyDimensionPreFilter, applyAnyAxisFilter } = require('./dimensionFilter');
const { scoreChunks } = require('./chunkScorer');
const { mapResults } = require('./resultMapper');

class SearchOrchestrator {

    static async executeSearch(params, intent) {
        const { query, limit, offset, client, companyType, project, fileType, year, product, keyword } = params;
        const clientFilter = client || companyType || '';
        const productFilter = product || '';
        const projectFilter = project || '';
        const keywordFilter = keyword || '';
        const yearFilter = year || '';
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

        // Resolve all user-facing facet filters through doc_metadata (user-entered source of truth).
        // This returns a strict fileName allowlist; clicking "ELGI" returns ONLY files explicitly
        // tagged clientName=ELGI, never files where "ELGI" merely appears in extracted text.
        let fileNameAllowlist = null;
        const hasMetadataFilter = !!(clientFilter || projectFilter || yearFilter || productFilter || keywordFilter);
        if (hasMetadataFilter) {
            const resolved = await resolveMetadataFilter(db, {
                client: clientFilter, project: projectFilter, year: yearFilter,
                product: productFilter, keyword: keywordFilter
            });
            if (resolved) {
                fileNameAllowlist = new Set(resolved.fileNames);
                console.log(`[FILE_ALLOWLIST] resolved ${fileNameAllowlist.size} fileNames from doc_metadata { client="${clientFilter}" project="${projectFilter}" year="${yearFilter}" product="${productFilter}" keyword="${keywordFilter}" }`);
                if (fileNameAllowlist.size === 0) {
                    return { results: [], total: 0, query: trimmedQuery, intent, service_status: 'ok', facets: {} };
                }
            }
        }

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
        const conditionGroups = buildConditionGroups({ ...params, fileNameAllowlist }, intent);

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
        const { dimRegexPromise, dimStructuredPromise, dimAnyAxisPromise, structuredRowPromise, dimPhase2Promise } =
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

        // Root-anchor retrieval — first non-numeric text token (intent.root) acts as the
        // primary anchor. Pulls chunks containing the root word or its synonyms so the
        // scorer can apply rootMatchBonus regardless of which other retrievers fired.
        const rootAnchorPromise = buildRootAnchorPromise(db, intent);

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
            const [metaHits, chunks, assets, vectorRes, dimRegexChunks, dimStructuredChunks, dimAnyAxisChunks, structuredRowChunks, prefixChunks, structuredLabelChunks, rangeChunks, rootAnchorChunks, dimPhase2Chunks] = await Promise.all([
                metaQueryPromise, chunkQueryPromise, assetQueryPromise, vectorQueryPromise,
                dimRegexPromise, dimStructuredPromise, dimAnyAxisPromise, structuredRowPromise,
                prefixPromise, structuredLabelPromise, rangePromise, rootAnchorPromise, dimPhase2Promise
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
            if (dimPhase2Chunks && dimPhase2Chunks.length > 0) {
                const seen = new Set(hitChunks.map(c => String(c._id)));
                let merged = 0;
                for (const c of dimPhase2Chunks) { if (!seen.has(String(c._id))) { hitChunks.push(c); merged++; } }
                console.log(`[DIM_PHASE2] ${dimPhase2Chunks.length} dim_index chunks (+${merged} new), pool: ${hitChunks.length}`);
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
            if (rootAnchorChunks && rootAnchorChunks.length > 0) {
                const seen = new Set(hitChunks.map(c => String(c._id)));
                let merged = 0;
                for (const c of rootAnchorChunks) { if (!seen.has(String(c._id))) { hitChunks.push(c); merged++; } }
                console.log(`[ROOT_ANCHOR] root="${intent.root?.word}" type=${intent.root?.type} → ${rootAnchorChunks.length} chunks (+${merged} new to pool)`);
            }
            console.log(`[SEARCH_POOL] text=${chunks.length} regex=${dimRegexChunks.length} structured=${dimStructuredChunks.length} anyAxis=${dimAnyAxisChunks?.length || 0} prefix=${prefixChunks?.length || 0} root=${rootAnchorChunks?.length || 0} pool=${hitChunks.length}`);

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

        // Spec-phrase metadata resolution — the user's authoritative variety labelling.
        // For "water wall paint booth", files tagged productName="WATER WALL PAINT BOOTH"
        // (or with "water wall" / "water" / "wall" in keywords or projectName) must rank
        // top among paint booth files. Resolved by user-entered doc_metadata, not extracted
        // text — so a file labeled WET TYPE doesn't get pulled in just because chunk_text
        // mentions "water" incidentally.
        let specPhraseMetaFiles = new Set();
        if (Array.isArray(intent.specPhrases) && intent.specPhrases.length > 0) {
            try {
                specPhraseMetaFiles = await resolveSpecPhraseMetadata(db, intent.specPhrases);
                if (specPhraseMetaFiles.size > 0) {
                    console.log(`[SPEC_PHRASE_META] phrase=[${intent.specPhrases.join('|')}] → ${specPhraseMetaFiles.size} files matched via doc_metadata`);
                    // Pull chunks of matched files into the scoring pool — they may have been
                    // excluded by dim retrieval (no chunk has the queried dim) yet still need
                    // to be scored because user-entered metadata identifies them as the right variety.
                    try {
                        const metaChunks = await db.collection('chunks')
                            .find({ file_name: { $in: [...specPhraseMetaFiles] } })
                            .limit(300)
                            .toArray();
                        const seen = new Set(hitChunks.map(c => String(c._id)));
                        let merged = 0;
                        for (const c of metaChunks) {
                            if (!seen.has(String(c._id))) { hitChunks.push(c); merged++; }
                        }
                        if (merged > 0) console.log(`[SPEC_PHRASE_META_POOL] +${merged} chunks merged from ${specPhraseMetaFiles.size} variety-tagged files`);
                        // Stamp these chunks into dimPassCache with baseline scores so they
                        // survive the dim-led scoring path (which reads from dimPassCache).
                        if (intent.dimensions) {
                            for (const c of metaChunks) {
                                if (!dimPassCache.has(String(c._id))) {
                                    dimPassCache.set(String(c._id), {
                                        dimScore:        1.0,
                                        dimAvgScore:     0.3,
                                        dimAxisCount:    Object.values(intent.dimensions).filter(v => v != null).length,
                                        dimMatchedAxes:  0
                                    });
                                }
                            }
                        }
                    } catch (e) {
                        console.warn('[SPEC_PHRASE_META_POOL_ERROR]', e.message);
                    }
                }
            } catch (e) {
                console.warn('[SPEC_PHRASE_META_ERROR]', e.message);
            }
        }

        // Phase 3: Score chunks and add to ranking engine
        scoreChunks({ hitChunks, intent, queryWords, trimmedQuery, metadataMatchedIds, structuredRowDocIds, structuredLabelDocIds, rrfKeywordRank, rrfVectorRank, dimPassCache, specPhraseMetaFiles, db, ranking });

        // Facets are computed AFTER results are finalised (see end of executeSearch).
        // The pre-scoring computation was removed because it inflated counts — showing
        // "PDF (20)" when only 2 PDFs ended up in displayed results. By computing from
        // mergedResults fileNames, the refine chips now exactly match what the user sees.
        let facets = { client: {}, project: {}, year: {}, product: {}, keywords: {}, fileType: {} };

        // Phase 4: Map, sort, post-filter and clip results
        const paginated = ranking.getPaginatedResults(offsetInt, limitInt);
        const { finalMapped, serviceStatus, noResults } = await mapResults({
            paginated, intent,
            params: { fileType, sortBy: params.sortBy, fileNameAllowlist },
            queryWords, db, vectorHits, specifiedAxes
        });

        if (noResults) {
            console.log('[PIPELINE_DONE] No results found matching specifications.');
            // Multi-pass refinement also fires on a noResults outcome — over-specified queries
            // often yield 0 results because every branch was a hard miss. Drop the last branch.
            // Same dim-guard as below — never widen a strict-dim query into a non-dim slim query.
            const dimWasSpecifiedOuter = !!(intent.dimensions || intent.singleDimSearch || intent.isFormulaDimSearch);
            if (!params._isRefinementPass && !dimWasSpecifiedOuter && intent.root && intent.branches && intent.branches.length > 1) {
                const refined = await SearchOrchestrator._refineSearch(params, intent, []);
                if (refined && refined.length > 0) {
                    console.log(`[PIPELINE_DONE] Refinement recovered ${refined.length} results`);
                    return { results: refined, intent, service_status: serviceStatus, facets };
                }
            }
            return { results: [], intent, service_status: serviceStatus };
        }

        // Multi-pass refinement — when the result set is thin (<3) and the query had
        // multiple branches (over-specified), drop the last branch and retry. Recursion is
        // guarded by params._isRefinementPass so a refinement pass never recurses again.
        //
        // SKIP refinement when the user typed an explicit dimension (intent.dimensions OR
        // singleDimSearch). The dim is a HARD constraint — refinement drops branches and
        // would lose the axis specification, returning files that ignore the user's stated
        // width/height/length. Better to show fewer dim-matching results than to dilute
        // with dim-irrelevant files. The dim-strict cap further trims to top 3 anyway.
        let mergedResults = finalMapped;
        const dimWasSpecified = !!(intent.dimensions || intent.singleDimSearch || intent.isFormulaDimSearch);
        if (!params._isRefinementPass && !dimWasSpecified && finalMapped.length < 3 && intent.root && intent.branches && intent.branches.length > 1) {
            const augmented = await SearchOrchestrator._refineSearch(params, intent, finalMapped);
            if (augmented && augmented.length > finalMapped.length) {
                mergedResults = augmented;
            }
        }

        // Top-5 precision cap (re-applied after refinement merge) — when query has >3 real
        // keywords (excluding dims/numbers/units/axis labels), only return the top 5 results.
        // Refinement-pass results would otherwise bypass the cap that mapResults already applied.
        if (!params._isRefinementPass) {
            const realKw = (queryWords || []).filter(w => {
                if (!w || w.length < 2) return false;
                if (/^\d/.test(w)) return false;
                if (/^(mm|cm|m|kw|hp|cfm|kg|ton|tonne|rpm|bar|psi)$/i.test(w)) return false;
                if (/^[lwhd]$/i.test(w)) return false;
                return true;
            });
            if (realKw.length > 3 && mergedResults.length > 5) {
                const before = mergedResults.length;
                mergedResults = mergedResults.slice(0, 5);
                console.log(`[TOP5_PRECISION_CAP] (post-merge) ${before} → 5 (${realKw.length} real keywords: ${realKw.join(', ')})`);
            }
        }

        // Spec-phrase precedence gate (post-merge) — same global rule as mapResults: when the
        // query has a residual spec phrase, drop results that don't match the phrase before
        // applying the dim-strict cap. Refinement may have merged in phraseless files; this
        // safeguards the merged result set.
        if (!params._isRefinementPass && Array.isArray(intent.specPhrases) && intent.specPhrases.length > 0) {
            const withPhrase = mergedResults.filter(r =>
                (r.debug_info?.spec_phrase_bonus || 0) > 0 ||
                (r.debug_info?.struct_phrase_bonus || 0) > 0 ||
                (r.debug_info?.meta_phrase_bonus || 0) > 0
            );
            if (withPhrase.length > 0 && withPhrase.length < mergedResults.length) {
                const before = mergedResults.length;
                mergedResults = withPhrase;
                console.log(`[SPEC_PHRASE_GATE] (post-merge) ${before} → ${withPhrase.length} (kept only files matching spec phrase: ${intent.specPhrases.join(' | ')})`);
            }
        }

        // Dim-strict top-3 cap (post-merge) — same rule as in resultMapper, re-applied here
        // because the refinement pass may have merged in slim-query results that bypass the
        // mapResults cap. When user typed a dimension formula, only the 3 closest matches
        // should surface regardless of how many came through retrieval/refinement.
        if (!params._isRefinementPass) {
            const userTypedDimQuery = !!(intent.dimensions || intent.isFormulaDimSearch || specifiedAxes >= 2);
            if (userTypedDimQuery && mergedResults.length > 3) {
                const before = mergedResults.length;
                mergedResults.sort((a, b) => {
                    // Spec-phrase-bearing files first (secondary safeguard after the gate above)
                    if (Array.isArray(intent.specPhrases) && intent.specPhrases.length > 0) {
                        const ap = (a.debug_info?.spec_phrase_bonus || 0) + (a.debug_info?.struct_phrase_bonus || 0) + (a.debug_info?.meta_phrase_bonus || 0);
                        const bp = (b.debug_info?.spec_phrase_bonus || 0) + (b.debug_info?.struct_phrase_bonus || 0) + (b.debug_info?.meta_phrase_bonus || 0);
                        if ((ap > 0) !== (bp > 0)) return (bp > 0 ? 1 : 0) - (ap > 0 ? 1 : 0);
                    }
                    const da = a.debug_info?.dimension_score || 0;
                    const db = b.debug_info?.dimension_score || 0;
                    if (Math.abs(da - db) > 0.05) return db - da;
                    return (b.score || 0) - (a.score || 0);
                });
                mergedResults = mergedResults.slice(0, 3);
                console.log(`[DIM_STRICT_CAP] (post-merge) ${before} → 3 (sorted by dimension_score desc)`);
            }
        }

        // Recompute facets from displayed result fileNames so refine chip counts
        // match exactly what the user sees on screen (no more "PDF (20)" when only
        // 2 PDFs are displayed). Single indexed $in lookup on doc_metadata.
        if (!params._isRefinementPass) {
            const displayedFileNames = [...new Set((mergedResults || []).map(r => r.name || r.file_name).filter(Boolean))];
            if (displayedFileNames.length > 0) {
                try {
                    const rawMetadataDocs = await db.collection('doc_metadata')
                        .find({ fileName: { $in: displayedFileNames } })
                        .toArray();
                    // Deduplicate by fileName — the same file may have multiple doc_metadata
                    // rows from re-uploads (different originalId, same fileName). For facet
                    // counting we want ONE record per displayed file so the count matches reality.
                    const metadataByFile = new Map();
                    for (const m of rawMetadataDocs) {
                        if (!metadataByFile.has(m.fileName)) metadataByFile.set(m.fileName, m);
                    }
                    for (const m of metadataByFile.values()) {
                        const fn = m.fileName;
                        if (m.clientName && m.clientName !== 'Unknown') facets.client[m.clientName] = (facets.client[m.clientName] || 0) + 1;
                        if (m.projectName && m.projectName !== 'Internal') facets.project[m.projectName] = (facets.project[m.projectName] || 0) + 1;
                        if (m.year && String(m.year).trim()) facets.year[String(m.year)] = (facets.year[String(m.year)] || 0) + 1;
                        if (m.productName && String(m.productName).trim()) facets.product[m.productName] = (facets.product[m.productName] || 0) + 1;
                        if (Array.isArray(m.keywords)) {
                            for (const kw of m.keywords) {
                                const tag = String(kw).trim();
                                if (tag.length >= 2) facets.keywords[tag] = (facets.keywords[tag] || 0) + 1;
                            }
                        }
                        const ext = (fn?.split('.').pop() || '').toLowerCase();
                        if (ext) facets.fileType[ext] = (facets.fileType[ext] || 0) + 1;
                    }
                    for (const key of Object.keys(facets)) {
                        facets[key] = Object.fromEntries(Object.entries(facets[key]).sort((a, b) => b[1] - a[1]).slice(0, 10));
                    }
                } catch (e) {
                    console.warn('[FACET_RECOMPUTE_ERROR]', e.message);
                }
            }
        }

        console.log(`[PIPELINE_DONE] Returned ${mergedResults.length} results | Duration: ${Date.now() - requestStart}ms`);
        return { results: mergedResults, intent, service_status: serviceStatus, facets };
    }

    /**
     * Multi-pass refinement helper — drops the trailing branch and re-runs the search.
     * Merges any new results onto `existing` without duplicating by _id.
     * Returns the merged list (may equal existing if refinement yielded nothing new).
     */
    static async _refineSearch(params, intent, existing) {
        const droppedBranch = intent.branches[intent.branches.length - 1];
        const slimQueryParts = [intent.root.word, ...intent.branches.slice(0, -1)];
        const slimmedQuery = slimQueryParts.join(' ').trim();
        if (!slimmedQuery || slimmedQuery === (params.query || '').trim()) return existing;

        console.log(`[REFINEMENT] Only ${existing.length} results — retrying without last branch "${droppedBranch}" → "${slimmedQuery}"`);
        try {
            const slimIntent = require('../../utils/queryParser').parseQueryIntent(slimmedQuery);
            const slimResult = await SearchOrchestrator.executeSearch(
                { ...params, query: slimmedQuery, _isRefinementPass: true },
                slimIntent
            );
            const seen = new Set(existing.map(r => String(r._id)));
            const merged = [...existing];
            const cap = Number(params.limit) || 20;
            for (const r of (slimResult.results || [])) {
                if (merged.length >= cap) break;
                if (!seen.has(String(r._id))) {
                    merged.push({ ...r, _refined: true });
                    seen.add(String(r._id));
                }
            }
            return merged;
        } catch (e) {
            console.warn('[REFINEMENT_ERROR]', e.message);
            return existing;
        }
    }
}

module.exports = SearchOrchestrator;
