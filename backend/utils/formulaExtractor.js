'use strict';

/**
 * Extracts formula-like patterns from text.
 * Detects expressions using =, +, -, ×, ÷, *, / operators.
 */

// Match patterns like: "Area = L × W", "V = I*R", "P = 2(L+W)", "F = ma + b"
const FORMULA_PATTERN = /[A-Za-z\d\s]{1,20}\s*(?:=|==)\s*[A-Za-z\d\s()+\-×÷\/*^.]{2,60}/g;

// Match standalone arithmetic expressions (without assignment) e.g. "2500 × 1200", "100 + 50 - 30"
const EXPRESSION_PATTERN = /\d+(?:\.\d+)?\s*(?:[×÷\/*]|\+|-)\s*\d+(?:\.\d+)?(?:\s*(?:[+\-×÷\/*])\s*\d+(?:\.\d+)?)*/g;

/**
 * Clean and de-duplicate formula results
 * @param {string[]} raw
 * @returns {string[]}
 */
function cleanFormulas(raw) {
    const seen = new Set();
    return raw
        .map(f => f.replace(/\s+/g, ' ').trim())
        .filter(f => {
            if (f.length < 3 || seen.has(f)) return false;
            seen.add(f);
            return true;
        });
}

/**
 * Extract formulas/expressions from text
 * @param {string} text
 * @returns {string[]}
 */
function extractFormulas(text) {
    if (!text || typeof text !== 'string') return [];

    const results = [];

    // Equation assignments: A = B * C
    const eqMatches = text.match(FORMULA_PATTERN) || [];
    results.push(...eqMatches);

    // Standalone arithmetic expressions
    const exprMatches = text.match(EXPRESSION_PATTERN) || [];
    results.push(...exprMatches);

    return cleanFormulas(results);
}

module.exports = { extractFormulas };
