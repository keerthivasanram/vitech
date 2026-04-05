const { getDb } = require('../db');
const cache = require('./cache');
const { parseSearchQuery } = require('./parser');
const { getVectorScores } = require('./vector');
const { scoreDocument } = require('./scorer');

/**
 * Highly optimized hybrid search engine aggregating DB regex, vector math, and caching.
 */
async function executeSearch(rawQuery, page = 0, pageSize = 20) {
    const startTime = Date.now();
    
    // 1. Parser Validation
    const parsed = parseSearchQuery(rawQuery);
    if (!parsed) return { matches: [] };

    // 2. Cache Interception
    const cacheKey = `Q|${parsed.searchBlobKey || parsed.cleaned}|P|${page}`;
    const cachedResp = cache.get(cacheKey);
    if (cachedResp) {
        console.log(`[CACHE HIT] "${rawQuery}" -> Returned instantly in ${Date.now() - startTime}ms`);
        return cachedResp;
    }
    console.log(`[CACHE MISS] Querying internal matrix for: "${rawQuery}"`);

    const db = getDb();
    const { isDimensionSearch, isFormulaDimSearch, dims } = parsed;
    const hasNumericDims = dims && (dims.L || dims.W || dims.H);

    // 3. Build MongoDB Query
    let dbQuery = {};
    const conditionGroups = [];

    // Keywords: $and means EVERY keyword must match in at least one of these fields
    if (parsed.searchKeywords.length > 0) {
        for (const kw of parsed.searchKeywords) {
            conditionGroups.push({
                $or: [
                    { search_blob: { $regex: kw, $options: "i" } },
                    { chunk_text: { $regex: kw, $options: "i" } },
                    { "metadata.product": { $regex: kw, $options: "i" } },
                    { keywords: { $regex: kw, $options: "i" } }
                ]
            });
        }
    }

    // Dimension Search: filter by hasDimensions boolean only — NO range constraints at DB level.
    // Tolerance comparison happens in the scorer, not here, to avoid zero-result failures.
    if (isDimensionSearch) {
        conditionGroups.push({ hasDimensions: true });
        console.log(`[DIM_DETECT] isDimensionSearch=true (formula=${isFormulaDimSearch}, hasNumericDims=${hasNumericDims}) → filtering by hasDimensions=true`);
    }

    if (conditionGroups.length > 0) dbQuery.$and = conditionGroups;

    // 4. Concurrent Cross-Fetch (Vector DB + Mongo)
    let [vectorMap, dbDocs] = await Promise.all([
        getVectorScores(parsed.originalQuery, 200),
        db.collection('chunks').find(dbQuery).limit(200).toArray()
    ]);

    // Fallback: If dimension filter returned nothing (old docs without hasDimensions field),
    // retry with all docs and let the scorer handle ranking.
    if (dbDocs.length === 0 && isDimensionSearch) {
        console.warn(`[FALLBACK] hasDimensions filter returned 0 docs (likely pre-migration data) — retrying without dimension filter.`);
        const fallbackConditions = conditionGroups.filter(c => !('hasDimensions' in c));
        const fallbackQuery = fallbackConditions.length > 0 ? { $and: fallbackConditions } : {};
        dbDocs = await db.collection('chunks').find(fallbackQuery).limit(200).toArray();
        console.log(`[FALLBACK] Fetched ${dbDocs.length} docs via keyword-only fallback.`);
    }

    console.log(`[DB FETCH] Extracted ${dbDocs.length} constrained chunks.`);

    // 5. Hybrid Scoring 
    let scoredResults = [];
    let dimMatchTotal = 0;

    for (const doc of dbDocs) {
        const vectorScore = vectorMap.get(doc.file_name) || vectorMap.get(String(doc.document_id)) || 0.5;
        const scoredDoc = scoreDocument(doc, parsed, vectorScore);

        // Strict dropoff for irrelevance (raised threshold when dimension boosting is active)
        if (scoredDoc.score < 0.2) continue;
        if (scoredDoc.dimension_score > 0) dimMatchTotal++;
        scoredResults.push(scoredDoc);
    }

    console.log(`[DIM_MATCH_COUNT] Total docs with dimension contribution: ${dimMatchTotal}`);

    // 6. Group by Unique File + Sort Organic
    const uniqueDocs = new Map();
    for (const doc of scoredResults) {
        const fileId = doc.file_name || doc.document_id;
        if (!uniqueDocs.has(fileId) || doc.score > uniqueDocs.get(fileId).score) {
            uniqueDocs.set(fileId, doc);
        }
    }

    const finalResults = Array.from(uniqueDocs.values());
    finalResults.sort((a, b) => b.score - a.score); // Highest relevance first

    // 7. Limit bounds
    const skip = page * pageSize;
    const pagedResults = finalResults.slice(skip, skip + pageSize);

    // 8. Payload Assembly for the UI
    const topFileNames = pagedResults.map(d => d.file_name).filter(Boolean);
    let parentDocsMap = new Map();
    if (topFileNames.length > 0) {
        const parents = await db.collection('documents').find({ name: { $in: topFileNames } }, { projection: { extracted_text: 0 } }).toArray();
        for (const p of parents) {
            parentDocsMap.set(p.name, p);
        }
    }

    const uiReadyMatches = pagedResults.map(sr => {
        const parent = parentDocsMap.get(sr.file_name) || {};
        return {
            id: parent.original_id || sr.document_id,
            file_name: sr.file_name,
            path: parent.path, 
            client: parent.client || "Unknown",
            project: parent.project || "Unknown",
            similarity: sr.score, 
            chunk_text: sr.chunk_text,
            debug_info: {
                keyword_score:   sr.keyword_score,
                dimension_score: sr.dimension_score,
                vector_score:    sr.vector_score,
                final_score:     sr.score
            }
        };
    });

    const execTime = Date.now() - startTime;
    console.log(`[EXECUTION TIME] Engine Complete. Sub-routine resolved in: ${execTime}ms. Outputting ${uiReadyMatches.length} docs.`);

    const finalResponse = { matches: uiReadyMatches };

    // 9. Attach to cache
    cache.set(cacheKey, finalResponse);

    return finalResponse;
}

module.exports = { executeSearch };
