const DIMENSION_TOLERANCE = 0.3; // 30% variance bound

/**
 * Score a single dimension value against the query value.
 * Returns:
 *   1.0  — exact / near match (within 30%)
 *   0.6  — moderate match (within 60%)
 *   0.2  — weak match (outside 60%)
 */
function scoreDimension(q, d) {
    if (!q || !d || d <= 0) return null; // null = "not applicable" (missing data)
    const diff = Math.abs(q - d);
    const maxAllowed = q * DIMENSION_TOLERANCE;

    if (diff <= maxAllowed)       return 1.0; // near-exact
    if (diff <= maxAllowed * 2)   return 0.6; // moderate
    return 0.2;                               // weak (was 0.1, raised to avoid zero-floor)
}

function scoreKeyword(text, kw) {
    if (!text) return 0;
    if (text.includes(kw)) return 1.0;

    // light fuzzy suffix fallback
    if (kw.length >= 4) {
        if (text.includes(kw.slice(0, -1))) return 0.6;
    }
    return 0;
}

/**
 * Calculate how well a document's dimensions match the query dimensions.
 *
 * @param {object}  queryDims         - { L, W, H } in meters (nulls allowed)
 * @param {object}  dbDims            - dimensions from doc metadata
 * @param {boolean} isDimensionSearch - true if query is a dimension search
 * @param {boolean} hasDimensions     - true if the doc itself has dimension data
 * @returns {{ score: number, hasAnyMatch: boolean, matchCount: number }}
 */
function calculateDimensionScore(queryDims, dbDims, isDimensionSearch, hasDimensions) {
    // Formula-only query (l x w x h) → no numeric dims to match against
    // Any doc that has dimensions gets a perfect score here
    if (isDimensionSearch && (!queryDims || (!queryDims.L && !queryDims.W && !queryDims.H))) {
        const score = hasDimensions ? 1.0 : 0.0;
        console.log(`[DIM_SCORE] Formula query → hasDimensions=${hasDimensions} → score=${score}`);
        return { score, hasAnyMatch: hasDimensions, matchCount: hasDimensions ? 1 : 0 };
    }

    // No dims in query and not a dimension search → neutral
    if (!queryDims || (!queryDims.L && !queryDims.W && !queryDims.H)) {
        return { score: 0.5, hasAnyMatch: false, matchCount: 0 };
    }

    // No dimension data in the doc
    if (!dbDims) {
        return { score: 0.0, hasAnyMatch: false, matchCount: 0 };
    }

    const dL = dbDims.length || dbDims.L || null;
    const dW = dbDims.width  || dbDims.W || null;
    const dH = dbDims.height || dbDims.H || null;

    const dimResults = [];
    if (queryDims.L && dL) { const s = scoreDimension(queryDims.L, dL); if (s !== null) dimResults.push({ dim: 'L', score: s }); }
    if (queryDims.W && dW) { const s = scoreDimension(queryDims.W, dW); if (s !== null) dimResults.push({ dim: 'W', score: s }); }
    if (queryDims.H && dH) { const s = scoreDimension(queryDims.H, dH); if (s !== null) dimResults.push({ dim: 'H', score: s }); }

    if (dimResults.length === 0) {
        // Doc claims to have dims but none of the queried dims were present
        console.log(`[DIM_SCORE] No matchable dimensions in doc → score=0.0`);
        return { score: 0.0, hasAnyMatch: false, matchCount: 0 };
    }

    const avgScore = dimResults.reduce((a, b) => a + b.score, 0) / dimResults.length;
    const matchCount = dimResults.filter(r => r.score >= 0.6).length;
    const hasAnyMatch = dimResults.some(r => r.score >= 0.6);

    console.log(`[DIM_SCORE] Per-dim: ${dimResults.map(r => `${r.dim}=${r.score}`).join(', ')} → avg=${avgScore.toFixed(3)} matchCount=${matchCount}`);

    return { score: avgScore, hasAnyMatch, matchCount };
}

/**
 * Score a single document against the parsed query.
 */
function scoreDocument(doc, parsedQuery, vectorScoreParam) {
    const { searchKeywords, dims, isDimensionSearch, isFormulaDimSearch } = parsedQuery;

    // 1. KEYWORD SCORE
    let kScore = 0.5;
    if (searchKeywords && searchKeywords.length > 0) {
        let total = 0;
        const blob = doc.search_blob || `${doc.chunk_text || ''} ${doc.metadata?.product || ''} ${(doc.keywords || []).join(' ')}`.toLowerCase();
        
        for (const kw of searchKeywords) {
            total += scoreKeyword(blob, kw);
        }
        kScore = total / searchKeywords.length;
    }

    // 2. DIMENSION SCORE
    const docHasDimensions = !!(doc.hasDimensions || doc.metadata?.hasDimensions);
    const dimResult = calculateDimensionScore(dims, doc.metadata?.dimensions, isDimensionSearch, docHasDimensions);
    let dScore = dimResult.score;

    // 3. VECTOR SCORE
    const vScore = typeof vectorScoreParam === 'number' ? vectorScoreParam : 0.5;

    // 4. HYBRID MATRIX ASSEMBLY (40/30/30)
    let finalScore = (kScore * 0.4) + (dScore * 0.3) + (vScore * 0.3);

    // 5. PARTIAL DIMENSION MATCH BOOST: +1.5 if at least one dimension scored >= 0.6
    if (dimResult.hasAnyMatch && (dims?.L || dims?.W || dims?.H)) {
        finalScore += 1.5;
        console.log(`[DIM_BOOST] +1.5 partial match boost applied (matchCount=${dimResult.matchCount})`);
    }

    // 6. DIMENSION DOCUMENT BOOST: +2.0 if this is a dimension search and doc has dimension data
    if (isDimensionSearch && docHasDimensions) {
        finalScore += 2.0;
        console.log(`[DIM_BOOST] +2.0 strong boost: isDimensionSearch=true & hasDimensions=true for "${doc.file_name}"`);
    }

    console.log(`[DIM_MATCH_COUNT] "${doc.file_name}" → dimMatchCount=${dimResult.matchCount} | finalScore=${finalScore.toFixed(3)}`);

    return {
        document_id:     doc.document_id || doc.id,
        file_name:       doc.file_name,
        chunk_text:      doc.chunk_text,
        keyword_score:   kScore,
        dimension_score: dScore,
        vector_score:    vScore,
        score:           finalScore
    };
}

module.exports = { scoreDocument };
