/**
 * Utility to parse search queries with domain-specific keyword intelligence.
 * Strip dimension tokens BEFORE other metadata to avoid year conflicts (e.g., 2000 L).
 */
const { parseDimensions } = require('../services/dimensionExtractor');
const { PRODUCT_MAP, DOC_TYPES, COMPANY_LIST, EQUIPMENT_COMPANIONS, MODIFIER_PATTERNS } = require('./keywordConfig');

// 3-axis labeled: L x W x H, L*W*H, L×W×H
const THREE_AXIS_LABELED = /\b[lL]\s*[x*×]\s*[wW]\s*[x*×]\s*[hH]\b/i;
// 2-axis labeled: L x W, W x H, L x H, D x H, etc.
const TWO_AXIS_LABELED   = /\b([lLwWdDhH])\s*[x*×]\s*([lLwWdDhH])\b/i;
// Pure number sequences (2 or 3 numbers joined by x/×/*) — no labels
const PURE_NUMBER_DIM    = /\b(\d+(?:\.\d+)?)\s*(mm|cm|m)?\s*[x*×]\s*(\d+(?:\.\d+)?)\s*(mm|cm|m)?(?:\s*[x*×]\s*(\d+(?:\.\d+)?)\s*(mm|cm|m)?)?\b/i;
// Diameter / Radius markers
const DIAMETER_PATTERN   = /(?:φ|Ø|dia\.?\s+|diameter\s+|D\s*=\s*)(\d+(?:\.\d+)?)\s*(mm|cm|m)?/i;
const RADIUS_PATTERN     = /(?:R\s*=\s*|radius\s+)(\d+(?:\.\d+)?)\s*(mm|cm|m)?/i;

/**
 * Detects a single number+unit token like "60mm", "100 cm", "2.5m".
 * Used as a size-hint when a full L×W×H set isn't present.
 */
const SINGLE_SIZE_PATTERN = /\b(\d+(?:\.\d+)?)\s*(mm|cm|m)\b/gi;

function parseQueryIntent(query) {
    if (!query || query === '*') return {};

    let originalQuery = query.trim();
    let cleaned = query.trim();

    // Extract negative keywords ("-spray" excludes "spray") BEFORE other parsing
    // so they don't pollute product/keyword detection.
    const excludeTerms = [];
    cleaned = cleaned.replace(/(^|\s)-([a-zA-Z0-9]{2,})/g, (m, prefix, term) => {
        excludeTerms.push(term.toLowerCase());
        return prefix; // drop the "-term" from the query
    }).trim();
    originalQuery = cleaned; // downstream parsing uses cleaned query

    const result = {
        company: null,
        product: null,
        docType: null,
        year: null,
        dimensions: null,
        isDimensionSearch: false,
        isFormulaDimSearch: false,
        isDimensionOnly: false,
        isDiameterSearch: false,
        diameter_mm: null,
        formulaAxes: 0,      // 2 or 3 when a labeled formula was detected
        sizeHints: [],        // e.g. ['60mm', '100mm'] — kept as text-search terms
        singleDimSearch: false,   // true when size hints exist but no labeled L/W/H axes
        singleDimValues: [],      // hint values normalized to METERS
        expandedKeywords: [],
        productKeywords: [],
        companionEquipment: [],  // related equipment for the detected product
        modifiers: [],           // phrase modifiers (e.g. "dry type", "stainless steel")
        excludeTerms,             // negative keywords (-foo) the user wants to exclude
        cleanedQuery: originalQuery
    };

    // Detect phrase modifiers BEFORE dimension/product parsing — capture them as atomic phrases
    // so individual tokens (e.g. "dry", "type") don't get re-parsed as standalone keywords later.
    for (const { pattern, phrase } of MODIFIER_PATTERNS) {
        if (pattern.test(originalQuery)) {
            if (!result.modifiers.includes(phrase)) result.modifiers.push(phrase);
            cleaned = cleaned.replace(pattern, ' ');
        }
    }

    const upperQuery = originalQuery.toUpperCase();

    // 1. EXTRACT DIMENSIONS FIRST (CRITICAL to avoid 2000 L -> year: 2000 conflict)
    //    Also collect single-size hints (e.g. "60mm") before stripping anything
    try {
        const dims = parseDimensions(originalQuery);
        if (dims && (dims.L || dims.W || dims.H)) {
            result.dimensions = {
                L: dims.L || null,
                W: dims.W || null,
                H: dims.H || null
            };
            result.isDimensionSearch = true;

            // Strip matched dimension block from "cleaned"
            if (dims.matchString) {
                const escaped = dims.matchString.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                cleaned = cleaned.replace(new RegExp(escaped, 'gi'), ' ').trim();
            }
        }
    } catch (e) {}

    // RANGE PATTERN: "5000-7000 cfm", "30 to 50 HP", "3000-4000mm"
    // Captures (low, high, optional unit). The unit qualifies what to search for in chunk text.
    // Each range produces { low, high, unit, raw } stored in result.ranges.
    result.ranges = [];
    const RANGE_PATTERN = /\b(\d+(?:\.\d+)?)\s*(?:-|–|—|to)\s*(\d+(?:\.\d+)?)\s*(mm|cm|m|hp|kw|cfm|m3\/hr|m3ph|rpm|kg|ton|tonne|°c|c|bar|psi)?\b/gi;
    let rangeMatch;
    while ((rangeMatch = RANGE_PATTERN.exec(originalQuery)) !== null) {
        const low = parseFloat(rangeMatch[1]);
        const high = parseFloat(rangeMatch[2]);
        const unit = (rangeMatch[3] || '').toLowerCase();
        // Skip degenerate or backwards ranges
        if (!isFinite(low) || !isFinite(high) || high <= low) continue;
        // Skip if this is actually a year range (both look like 19xx/20xx and no unit)
        if (!unit && low >= 1900 && low <= 2100 && high >= 1900 && high <= 2100) continue;
        result.ranges.push({ low, high, unit, raw: rangeMatch[0] });
        // Strip from cleaned so individual numbers aren't re-parsed as separate hints
        const safe = rangeMatch[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        cleaned = cleaned.replace(new RegExp(safe, 'i'), ' ').trim();
    }
    if (result.ranges.length > 0) {
        result.isDimensionSearch = true;
    }

    // Collect ALL single size tokens from the original query (before anything is stripped).
    // These are kept as text-search keywords even if full L/W/H wasn't parsed.
    const sizeTokenPattern = /\b(\d+(?:\.\d+)?)\s*(mm|cm|m)\b/gi;
    let sizeMatch;
    while ((sizeMatch = sizeTokenPattern.exec(originalQuery)) !== null) {
        const compact = (sizeMatch[1] + sizeMatch[2]).toLowerCase();  // "60mm"
        if (!result.sizeHints.includes(compact)) result.sizeHints.push(compact);
    }
    if (result.sizeHints.length > 0) {
        result.isDimensionSearch = true;
    }

    // When size hints exist but no full L/W/H was parsed, treat each hint as an any-axis filter.
    if (result.sizeHints.length > 0 && !result.dimensions) {
        result.singleDimSearch = true;
        result.singleDimValues = result.sizeHints.map(sh => {
            const m = sh.match(/^(\d+(?:\.\d+)?)(mm|cm|m)$/i);
            if (!m) return null;
            let v = parseFloat(m[1]);
            const u = m[2].toLowerCase();
            if (u === 'mm') v = v / 1000;
            if (u === 'cm') v = v / 100;
            // physical machines don't have sub-5mm axes in raw meters
            if (u === 'm' && v >= 100) v = v / 1000;
            return v;
        }).filter(Boolean);
    }

    // Multi-pattern formula detection (runs AFTER parseDimensions so labels-with-numbers are already captured)
    if (THREE_AXIS_LABELED.test(cleaned)) {
        result.isDimensionSearch   = true;
        result.isFormulaDimSearch  = true;
        result.formulaAxes         = 3;
        cleaned = cleaned.replace(THREE_AXIS_LABELED, ' ').trim();
    } else if (TWO_AXIS_LABELED.test(cleaned)) {
        result.isDimensionSearch   = true;
        result.isFormulaDimSearch  = true;
        result.formulaAxes         = 2;
        cleaned = cleaned.replace(TWO_AXIS_LABELED, ' ').trim();
    } else if (!result.isDimensionSearch && PURE_NUMBER_DIM.test(cleaned)) {
        // Pure number sequence (e.g. "2000 x 1500") not already caught by parseDimensions
        result.isDimensionSearch  = true;
        result.isFormulaDimSearch = true;
        result.formulaAxes        = cleaned.match(/[x*×]/g)?.length >= 2 ? 3 : 2;
    }

    // When PURE_NUMBER_DIM fired but parseDimensions couldn't parse labeled axes,
    // extract L/W/H from the raw numbers so structured range queries are used instead
    // of the weaker hasDimensions presence-only path.
    if (result.isFormulaDimSearch && !result.dimensions) {
        const pureMatch = cleaned.match(
            /(\d+(?:\.\d+)?)\s*(mm|cm|m)?\s*[x*×]\s*(\d+(?:\.\d+)?)\s*(mm|cm|m)?(?:\s*[x*×]\s*(\d+(?:\.\d+)?)\s*(mm|cm|m)?)?/i
        );
        if (pureMatch) {
            const toM = (v, u, globalU) => {
                let val = parseFloat(v);
                const unit = (u || globalU || (val > 10 ? 'mm' : 'm')).toLowerCase();
                if (unit === 'mm') return val / 1000;
                if (unit === 'cm') return val / 100;
                if (unit === 'm' && val >= 100) return val / 1000;
                return val;
            };
            const globalU = pureMatch[2] || pureMatch[4] || pureMatch[6] || (parseFloat(pureMatch[1]) > 10 ? 'mm' : 'm');
            result.dimensions = {
                L: toM(pureMatch[1], pureMatch[2], globalU),
                W: toM(pureMatch[3], pureMatch[4], globalU),
                H: pureMatch[5] ? toM(pureMatch[5], pureMatch[6], globalU) : null
            };
        }
    }

    // Diameter / Radius detection (independent of axis labeling)
    const diaMatch = DIAMETER_PATTERN.exec(originalQuery) || RADIUS_PATTERN.exec(originalQuery);
    if (diaMatch) {
        const v = parseFloat(diaMatch[1]);
        const u = (diaMatch[2] || 'mm').toLowerCase();
        result.isDimensionSearch = true;
        result.isDiameterSearch  = true;
        result.diameter_mm       = u === 'm' ? v * 1000 : u === 'cm' ? v * 10 : v;
        const compact = diaMatch[1] + (diaMatch[2] || 'mm').toLowerCase();
        if (!result.sizeHints.includes(compact)) result.sizeHints.push(compact);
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
        const catRegex = new RegExp(`\\b${category.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
        if (catRegex.test(cleaned) || synonyms.some(s => new RegExp(`\\b${s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(cleaned))) {
            result.product = category;
            result.expandedKeywords = [...synonyms];
            result.companionEquipment = EQUIPMENT_COMPANIONS[category] || [];
            cleaned = cleaned.replace(catRegex, ' ');
            synonyms.forEach(s => { cleaned = cleaned.replace(new RegExp(`\\b${s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'gi'), ' '); });
            break;
        }
    }

    // 4. Extract Company
    // Sort by length descending so multi-word names (e.g. "SURIN AUTOMOTIVES") match before single words
    const sortedCompanies = [...COMPANY_LIST].sort((a, b) => b.length - a.length);
    const company = sortedCompanies.find(c => {
        const regex = new RegExp(`\\b${c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
        return regex.test(cleaned);
    });
    if (company) {
        result.company = company;
        cleaned = cleaned.replace(new RegExp(`\\b${company.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'gi'), ' ').trim();
    }

    // 5. Extract Year (Now 2000 L is just L, so 2000 is gone)
    const yearMatch = cleaned.match(/\b(19\d{2}|20\d{2})\b/);
    if (yearMatch) {
        result.year = yearMatch[1];
        cleaned = cleaned.replace(yearMatch[0], ' ').trim();
    }

    // 6. Tokenization Cleanup — strip dimension labels/units/bare numbers
    //    BUT do NOT strip the size hints we already captured (they stay in productKeywords below).
    cleaned = cleaned.replace(/\b[LWH]\b/gi, ' ')
                     .replace(/\b(mm|cm)\b/gi, ' ')
                     .replace(/(?<![a-z])\bm\b(?![a-z])/gi, ' ')  // standalone 'm' only
                     .replace(/\b[0-9]+(?:\.[0-9]+)?\b/g, ' ');

    const stopWords = new Set([
        'what','how','where','when','who','why','are','the','is','and','for',
        'with','about','can','you','tell','me','details','info','information',
        'dimensions','show','find','search','get','size','drawing','layout',
        'offer','techno','commercial','price','specification'
    ]);

    const textKeywords = cleaned.split(/\s+/).filter(w => w.length > 2 && !stopWords.has(w.toLowerCase()));

    // Merge text keywords with size hints — size hints always kept for text scoring
    result.productKeywords = [...new Set([...textKeywords, ...result.sizeHints])];

    // 7. Dimension-Only Priority: only when NOTHING else was found
    result.isDimensionOnly = !!(
        result.isDimensionSearch &&
        !result.company && !result.product && !result.docType && !result.year &&
        result.sizeHints.length === 0 && // a plain size hint is NOT dimension-only
        !result.isDiameterSearch          // diameter searches handled separately
    );

    // 7b. SPEC PHRASES — multi-word residual phrase after product/modifier/dim are stripped.
    //     These are the user's spec discriminators (e.g. for query "paint booth activated
    //     carbon chamber" → product=PAINT BOOTH stripped → residual="activated carbon chamber").
    //     Scorer rewards chunks/structured_rows that contain the phrase as a substring,
    //     so files like BLIX (which list "activated carbon chamber" in their spec table)
    //     beat files that only have those words scattered as separate tokens.
    result.specPhrases = [];
    const residualTokens = cleaned.toLowerCase()
        .split(/\s+/)
        .map(w => w.trim())
        .filter(w => w && w.length >= 3 && !/^\d/.test(w) && !stopWords.has(w));
    if (residualTokens.length >= 2) {
        result.specPhrases.push(residualTokens.join(' '));
    }
    // Include detected modifiers in specPhrases so the spec-phrase gate filters by
    // variety qualifiers uniformly. Without this, "dry type paint booth" (modifier
    // captured atomically) bypasses the gate that "water wall paint booth" (residual
    // phrase) goes through — leading to inconsistent variety filtering.
    if (Array.isArray(result.modifiers) && result.modifiers.length > 0) {
        for (const m of result.modifiers) {
            if (!result.specPhrases.includes(m)) result.specPhrases.push(m);
        }
    }

    // 8. ROOT + BRANCHES — first non-numeric text token becomes the root anchor.
    //    Root is classified as product (PRODUCT_MAP) / client (COMPANY_LIST) / generic.
    //    Used by the scorer to weight chunks containing the root much higher than
    //    chunks that only match the branches (dim/material/year modifiers).
    result.root = null;
    result.branches = [];

    const originalTokens = originalQuery.split(/\s+/).filter(Boolean);
    let rootToken = null;
    let rootIdx = -1;
    const skipStop = new Set(['what','how','find','show','give','list','with','for','the','and','from','have','need','about']);

    for (let i = 0; i < originalTokens.length; i++) {
        const tok = originalTokens[i].toLowerCase();
        if (/^\d/.test(tok)) continue;                       // pure numbers / "4m" / "10mm"
        if (/^[lwhd]$/.test(tok)) continue;                  // axis labels
        if (/^(mm|cm|m|kw|hp|cfm)$/.test(tok)) continue;     // bare units
        if (tok.length < 2) continue;
        if (skipStop.has(tok)) continue;
        rootToken = tok;
        rootIdx = i;
        break;
    }

    if (rootToken) {
        let type = 'generic';
        let matchedKey = rootToken;
        let synonyms = [];

        // Product match (exact or synonym, single-word or multi-word)
        for (const [cat, syns] of Object.entries(PRODUCT_MAP)) {
            const catLower = cat.toLowerCase();
            if (catLower === rootToken || catLower.split(/\s+/).includes(rootToken)
                || syns.some(s => {
                    const sl = s.toLowerCase();
                    return sl === rootToken || sl.split(/\s+/).includes(rootToken);
                })) {
                type = 'product';
                matchedKey = cat;
                synonyms = [cat, ...syns];
                break;
            }
        }
        // Client match if not already a product
        if (type === 'generic') {
            for (const c of COMPANY_LIST) {
                const cl = c.toLowerCase();
                if (cl === rootToken || cl.split(/\s+/).includes(rootToken)) {
                    type = 'client';
                    matchedKey = c;
                    synonyms = [c];
                    break;
                }
            }
        }

        result.root = {
            word: rootToken,
            type,
            matchedKey,
            synonyms,
            position: rootIdx
        };

        result.branches = originalTokens
            .map(t => t.toLowerCase())
            .filter((t, i) => i !== rootIdx && t.length > 1);
    }

    return result;
}

module.exports = { parseQueryIntent, PRODUCT_MAP, DOC_TYPES, COMPANY_LIST, EQUIPMENT_COMPANIONS };
