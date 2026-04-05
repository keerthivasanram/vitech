/**
 * Utility to parse search queries with domain-specific keyword intelligence.
 * Strip dimension tokens BEFORE other metadata to avoid year conflicts (e.g., 2000 L).
 */
const { parseDimensions } = require('../services/dimensionExtractor');
const { PRODUCT_MAP, DOC_TYPES, COMPANY_LIST } = require('./keywordConfig');

/**
 * Detects formula-style dimension queries like:
 *   "l x w x h", "LxWxH", "l*w*h", "l×w×h"
 */
const FORMULA_DIM_PATTERN = /\b[lL]\s*[x*×]\s*[wW]\s*[x*×]\s*[hH]\b|\b[lL][x*×][wW][x*×][hH]\b/i;

function parseQueryIntent(query) {
    if (!query || query === '*') return {};
    
    let originalQuery = query.trim();
    let cleaned = query.trim();
    const result = {
        company: null,
        product: null,
        docType: null,
        year: null,
        dimensions: null,
        isDimensionSearch: false,
        isFormulaDimSearch: false,
        isDimensionOnly: false,
        expandedKeywords: [],
        productKeywords: [],
        cleanedQuery: originalQuery 
    };

    const upperQuery = originalQuery.toUpperCase();

    // 1. EXTRACT DIMENSIONS FIRST (CRITICAL to avoid 2000 L -> year: 2000 conflict)
    try {
        const dims = parseDimensions(originalQuery);
        if (dims && (dims.L || dims.W || dims.H)) {
            result.dimensions = {
                L: dims.L || null,
                W: dims.W || null,
                H: dims.H || null
            };
            result.isDimensionSearch = true;
            
            // Strip matched dimension block from "cleaned" immediately
            if (dims.matchString) {
                const escaped = dims.matchString.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                cleaned = cleaned.replace(new RegExp(escaped, 'gi'), ' ').trim();
            }
        }
    } catch (e) {}

    // Special formula detection
    if (FORMULA_DIM_PATTERN.test(cleaned)) {
        result.isDimensionSearch = true;
        result.isFormulaDimSearch = true;
        cleaned = cleaned.replace(FORMULA_DIM_PATTERN, ' ').trim();
    }

    // 2. Detect Document Type
    for (const [type, synonyms] of Object.entries(DOC_TYPES)) {
        if (cleaned.toUpperCase().includes(type) || synonyms.some(s => cleaned.toUpperCase().includes(s))) {
            result.docType = type;
            cleaned = cleaned.replace(new RegExp(`\\b${type}\\b`, 'gi'), ' ');
            synonyms.forEach(s => { cleaned = cleaned.replace(new RegExp(`\\b${s}\\b`, 'gi'), ' '); });
            break;
        }
    }

    // 3. Detect Product Category
    for (const [category, synonyms] of Object.entries(PRODUCT_MAP)) {
        const catRegex = new RegExp(`\\b${category}\\b`, 'i');
        if (catRegex.test(cleaned) || synonyms.some(s => new RegExp(`\\b${s}\\b`, 'i').test(cleaned))) {
            result.product = category;
            result.expandedKeywords = [...synonyms];
            cleaned = cleaned.replace(catRegex, ' ');
            synonyms.forEach(s => { cleaned = cleaned.replace(new RegExp(`\\b${s}\\b`, 'gi'), ' '); });
            break;
        }
    }

    // 4. Extract Company
    const company = COMPANY_LIST.find(c => {
        const regex = new RegExp(`\\b${c}\\b`, 'i');
        return regex.test(cleaned);
    });
    if (company) {
        result.company = company;
        cleaned = cleaned.replace(new RegExp(`\\b${company}\\b`, 'gi'), ' ').trim();
    }

    // 5. Extract Year (Now 2000 L is just L, so 2000 is gone)
    const yearMatch = cleaned.match(/\b(19\d{2}|20\d{2})\b/);
    if (yearMatch) {
        result.year = yearMatch[1];
        cleaned = cleaned.replace(yearMatch[0], ' ').trim();
    }

    // 6. Tokenization Cleanup
    // Strip leftovers like L, W, H labels and units
    cleaned = cleaned.replace(/\b[LWH]\b/gi, ' ')
                     .replace(/\b(mm|cm|m)\b/gi, ' ')
                     .replace(/\b[0-9]+(\.[0-9]+)?\b/g, ' '); 

    const stopWords = new Set(['what','how','where','when','who','why','are','the','is','and','for','with','about','can','you','tell','me','details','info','information','dimensions','show','find','search','get','size','drawing','layout','offer','techno','commercial','price']);
    
    result.productKeywords = cleaned.split(/\s+/)
        .filter(w => w.length > 2 && !stopWords.has(w.toLowerCase()));

    // 7. Dimension-Only Priority
    result.isDimensionOnly = !!(result.isDimensionSearch && !result.company && !result.product && !result.year);

    return result;
}

module.exports = { parseQueryIntent, PRODUCT_MAP, DOC_TYPES, COMPANY_LIST };
