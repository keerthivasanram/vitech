/**
 * queryNormalizer.js
 * Extracts technical specifications, dimensions, and measurements from search queries.
 * Supports LxWxH, L*W*H, and value+unit formats (e.g., 10kg, 500mm).
 */

// Comprehensive list of common technical units, sorted by length descending to ensure longest match
const COMMON_UNITS = [
    'mm', 'cm', 'm', 'km', 'in', 'inch', 'inches', 'ft', 'feet',
    'kg', 'g', 'mg', 'lb', 'lbs', 'pound', 'pounds',
    'l', 'ml', 'cl', 'dl', 'oz',
    'v', 'volt', 'volts', 'a', 'amp', 'amps', 'w', 'watt', 'watts',
    'hz', 'khz', 'mhz', 'ghz', 'pa', 'bar', 'psi', 'kpa'
].sort((a, b) => b.length - a.length);

/**
 * Extracts dimensions like 2000 x 1000 x 500 or 2000*1000.
 * @param {string} query 
 * @returns {string[][]} Array of dimension sets (each set is [L, W, H] or [L, W])
 */
function extractDimensions(query) {
    // Allows: 2000mm x 1000mm x 500mm, 2000 L x 1000 W x 500 H, 2000*1000/500
    // Component: Digit(number) + optional labels (must not be a separator)
    // Separator: x, X, *, /
    const component = `(\\d+(?:\\.\\d+)?)(?:\\s+(?![xX*/])\\w+)*`;
    const separator = `\\s*[xX*/]\\s*`;
    const dimRegex = new RegExp(`${component}${separator}${component}(?:${separator}${component})?`, 'g');
    
    const matches = [];
    let match;
    while ((match = dimRegex.exec(query)) !== null) {
        // Filter out non-numeric groups
        const dims = match.slice(1).filter(v => v !== undefined && !isNaN(parseFloat(v)));
        matches.push(dims);
    }
    return matches;
}

/**
 * Extracts measurements like 10kg, 500 mm.
 * @param {string} query 
 * @returns {Array<{value: string, unit: string}>}
 */
function extractMeasurements(query) {
    const measurements = [];
    const unitPattern = COMMON_UNITS.join('|');
    const measRegex = new RegExp(`(\\d+(?:\\.\\d+)?)\\s*(${unitPattern})\\b`, 'gi');
    
    let match;
    while ((match = measRegex.exec(query)) !== null) {
        measurements.push({
            value: match[1],
            unit: match[2].toLowerCase()
        });
    }
    return measurements;
}

/**
 * Converts extracted data into a list of POSIX regex strings for PostgreSQL.
 * @param {string} query 
 * @returns {string[]} Array of regex patterns
 */
function generateRegexPatterns(query) {
    const patterns = [];
    
    // 1. Dimensions (L.*W.*H)
    const dimensions = extractDimensions(query);
    dimensions.forEach(dim => {
        // Use [^0-9]* to separate numbers instead of .* for better precision (don't skip numbers)
        // However, user suggested .*, and it might be safer for things like "2000 (L) x 1000 (W)"
        // Let's stick to the user's suggestion but use more restrictive [^0-9]* if needed.
        // Actually, .* is what the user asked for: "num1.*num2.*num3"
        patterns.push(dim.join('.*'));
    });
    
    // 2. Unit Measurements (Value\s*Unit)
    const measurements = extractMeasurements(query);
    measurements.forEach(meas => {
        patterns.push(`${meas.value}\\s*${meas.unit}`);
    });
    
    return patterns;
}

const SYNONYMS = {
    'draught': 'draft',
    'ahu': 'air handling unit',
    'asu': 'air supply unit',
    'fcc': 'fume extraction system',
    'dcs': 'dust collection system'
};

/**
 * Normalizes text for consistent searching
 */
function normalizeText(text) {
    if (!text) return '';
    let normalized = text.toLowerCase();
    
    // Replace synonyms
    for (const [key, value] of Object.entries(SYNONYMS)) {
        const regex = new RegExp(`\\b${key}\\b`, 'g');
        normalized = normalized.replace(regex, value);
    }
    
    // Convert units (e.g., 12000mm -> 12m)
    normalized = normalized.replace(/\b(\d+(?:\.\d+)?)\s*mm\b/g, (match, p1) => {
        const meters = parseFloat(p1) / 1000;
        return `${meters}m`;
    });
    normalized = normalized.replace(/\b(\d+(?:\.\d+)?)\s*cm\b/g, (match, p1) => {
        const meters = parseFloat(p1) / 100;
        return `${meters}m`;
    });
    
    // Remove extra spaces
    normalized = normalized.replace(/\s+/g, ' ').trim();
    
    return normalized;
}

module.exports = {
    extractDimensions,
    extractMeasurements,
    generateRegexPatterns,
    normalizeText
};
