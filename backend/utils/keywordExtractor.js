const { PRODUCT_MAP, DOC_TYPES } = require('./keywordConfig');

// Flatten all product categories, doc types, and synonyms into a single searchable list
const ALL_KEYWORDS = [
    ...Object.keys(PRODUCT_MAP),
    ...Object.values(PRODUCT_MAP).flat(),
    ...Object.keys(DOC_TYPES),
    ...Object.values(DOC_TYPES).flat()
].map(k => k.toLowerCase());

/**
 * Extracts important keyword phrases from a given text.
 * @param {string} text - The input text or chunk
 * @returns {string[]} Array of lowercased keywords found in the text
 */
function extractKeywords(text) {
    if (!text) return [];
    
    const lowerText = text.toLowerCase();
    const foundKeywords = new Set();
    
    ALL_KEYWORDS.forEach(kw => {
        if (lowerText.includes(kw)) {
            // Further verify it's not a substring of a larger word
            // using boundary logic, though simple includes() is often good enough for phrase matching
            const boundaryRegex = new RegExp(`\\b${kw}\\b`, 'i');
            if (boundaryRegex.test(lowerText)) {
                foundKeywords.add(kw);
            }
        }
    });

    return Array.from(foundKeywords);
}

module.exports = { extractKeywords };
