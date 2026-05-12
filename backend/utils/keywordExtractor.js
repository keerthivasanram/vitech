const { PRODUCT_MAP, DOC_TYPES } = require('./keywordConfig');

// ─── Domain Keywords ──────────────────────────────────────────────────────────
const ALL_KEYWORDS = [
    ...Object.keys(PRODUCT_MAP),
    ...Object.values(PRODUCT_MAP).flat(),
    ...Object.keys(DOC_TYPES),
    ...Object.values(DOC_TYPES).flat()
].map(k => k.toLowerCase());

// ─── Stopwords List ───────────────────────────────────────────────────────────
const STOPWORDS = new Set([
    'a', 'an', 'the', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for',
    'of', 'with', 'by', 'from', 'is', 'are', 'was', 'were', 'be', 'been',
    'being', 'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would',
    'could', 'should', 'may', 'might', 'shall', 'can', 'not', 'no', 'nor',
    'so', 'yet', 'both', 'either', 'neither', 'each', 'few', 'more', 'most',
    'other', 'some', 'such', 'than', 'that', 'these', 'this', 'those',
    'which', 'while', 'as', 'if', 'then', 'into', 'up', 'out', 'about',
    'above', 'after', 'before', 'between', 'through', 'during', 'under',
    'again', 'any', 'all', 'also', 'only', 'very', 'just', 'now', 'how',
    'when', 'where', 'who', 'what', 'there', 'their', 'they', 'our',
    'your', 'its', 'we', 'he', 'she', 'it', 'i', 'me', 'my', 'his', 'her',
    'us', 'you', 'him', 'them', 'per', 'ref', 'no', 'sl', 'sr', 'page',
    'date', 'rev', 'note', 'notes', 'total', 'unit', 'units', 'nos'
]);

/**
 * Extracts domain-specific keywords from PRODUCT_MAP / DOC_TYPES.
 * @param {string} text
 * @returns {string[]}
 */
function extractDomainKeywords(text) {
    if (!text) return [];
    const lowerText = text.toLowerCase();
    const found = new Set();

    ALL_KEYWORDS.forEach(kw => {
        if (lowerText.includes(kw)) {
            const boundaryRegex = new RegExp(`\\b${kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
            if (boundaryRegex.test(lowerText)) {
                found.add(kw);
            }
        }
    });

    return Array.from(found);
}

/**
 * Extracts generic meaningful words by tokenising the text and removing stopwords.
 * Keeps words >= 3 characters that are not numbers-only.
 * @param {string} text
 * @returns {string[]}
 */
function extractGenericKeywords(text) {
    if (!text) return [];

    const tokens = text
        .toLowerCase()
        .replace(/[^a-z0-9\s]/gi, ' ')  // strip punctuation
        .split(/\s+/)
        .filter(w => {
            if (!w || w.length < 3) return false;          // too short
            if (/^\d+$/.test(w)) return false;             // pure numbers
            if (STOPWORDS.has(w)) return false;            // stopword
            return true;
        });

    return Array.from(new Set(tokens));
}

/**
 * Combined extractor: domain keywords + generic meaningful words.
 * @param {string} text - The input text or chunk
 * @returns {string[]} Deduplicated array of lowercased keywords
 */
function extractKeywords(text) {
    if (!text) return [];
    const domain = extractDomainKeywords(text);
    const generic = extractGenericKeywords(text);

    // Merge, domain keywords first
    const merged = new Set([...domain, ...generic]);
    return Array.from(merged).slice(0, 100); // cap at 100 to avoid oversized docs
}

module.exports = { extractKeywords };
