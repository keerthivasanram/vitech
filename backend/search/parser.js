const { parseQueryIntent } = require('../utils/queryParser');
const { extractKeywords } = require('../utils/keywordExtractor');

/**
 * Normalizes user search input and extracts intents/keywords metrics.
 * Now standardized on METERS during dimension extraction.
 */
function parseSearchQuery(query) {
    if (!query) return null;

    const intent = parseQueryIntent(query);
    let dims = intent.dimensions || { L: null, W: null, H: null };
    let cleaned = (intent.cleanedQuery || "").toLowerCase();

    // Mapping intent.dimensions (already in METERS) to engine-expected L/W/H keys
    // This is already done in queryParser by returning result.dimensions as {L, W, H}

    // Extract Keywords: Use the cleaned query string from intent which HAS stripped dimensions
    const searchKeywords = [...intent.productKeywords, ...intent.expandedKeywords];
    
    // De-dupe and filter tiny tokens
    const finalKeywords = [...new Set(searchKeywords)].filter(k => k && k.length > 2 && isNaN(k));

    return {
        originalQuery: query,
        intent,
        dims,
        cleaned,
        searchKeywords: finalKeywords,
        isDimensionSearch:   !!intent.isDimensionSearch,
        isFormulaDimSearch:  !!intent.isFormulaDimSearch
    };
}

module.exports = { parseSearchQuery };
