'use strict';

/**
 * AXIS_ALIASES — single source of truth for dimension role detection.
 *
 * Maps each canonical role to all the aliases / abbreviations / variants a user
 * might type OR a document might contain. Consumed by:
 *   - backend/services/dimensionExtractor.v2.js  (parser)
 *   - backend/utils/queryParser.js               (query intent expansion)
 *   - backend/services/search/chunkScorer.js     (role match scoring)
 *   - doc-embedding-system/backend/services/table_enricher.py (Python port)
 *
 * Conventions:
 *   - All aliases are case-insensitive at consumption time
 *   - Multi-word aliases ('mm thk') must be matched as phrases, not split
 *   - Single-letter aliases (L, W, H, D) require disambiguating context
 *     (trailing value, enclosing parens, or =/: separator) — the parser
 *     enforces this to avoid matching every English letter
 */

const AXIS_ALIASES = {
    length: [
        'length', 'long', 'longitudinal', 'span',
        'L', 'LG', 'LEN'
    ],
    width: [
        'width', 'wide', 'breadth', 'broad',
        'W', 'WD', 'WDT'
    ],
    height: [
        'height', 'high', 'tall', 'vertical', 'clearance',
        'H', 'HT', 'HGT'
    ],
    depth: [
        // Distinct role from length — engineering-correct (e.g. paint booth
        // depth = how deep into the room, not the L axis).
        'depth', 'deep',
        'D', 'DP', 'DPT'
    ],
    diameter: [
        'diameter', 'dia', 'dia.', 'D=',
        'Ø', 'φ', 'phi',
        'OD', 'ID',     // outer/inner diameter — both map to diameter for retrieval
        'NB', 'DN'      // nominal bore / diameter nominal — pipe-sizing standards
    ],
    thickness: [
        'thickness', 'thick', 'thk', 'mm-thk', 'mm thk',
        't=', 'gauge', 'ga'
    ],
    radius: [
        'radius', 'rad', 'R='
    ],
    weight: [
        'weight', 'wt', 'mass',
        'kg', 'kgs', 'ton', 'tons', 'tonne'
    ],
    capacity: [
        // Bare 'L' is NOT included here — it conflicts with the length alias 'L'
        // and the parser cannot reliably disambiguate without unit context.
        // Use 'liters' / 'litres' / explicit forms instead.
        'capacity', 'volume', 'cap',
        'cu.m', 'cu m', 'm3', 'm^3',
        'liters', 'litres',
        'cfm', 'm3/hr', 'm3ph'
    ]
};

/**
 * Reverse index — alias (lowercase) → canonical role.
 * Built once at module load. For aliases that map to multiple roles (e.g. 'L'
 * for length vs litres, 'D' for depth vs diameter), the FIRST occurrence wins;
 * use the parser's context (unit / separator / parens) to disambiguate.
 */
const ALIAS_TO_ROLE = (() => {
    const map = new Map();
    for (const [role, aliases] of Object.entries(AXIS_ALIASES)) {
        for (const alias of aliases) {
            const key = alias.toLowerCase();
            if (!map.has(key)) map.set(key, role);
        }
    }
    return map;
})();

/**
 * Tolerance per role (fractional, e.g. 0.05 = ±5%). Used by both the dimension
 * pre-filter and the chunkScorer to decide if a stored value matches a queried one.
 * Tighter for engineering parts where size IS the product identity.
 */
const DEFAULT_TOLERANCES = {
    length:    0.05,
    width:     0.05,
    height:    0.05,
    depth:     0.05,
    diameter:  0.03,    // engineering parts are size-specific
    thickness: 0.02,    // 2mm vs 3mm = different product
    radius:    0.05,
    weight:    0.10,
    capacity:  0.10
};

/**
 * Unit conversion factors → millimetres (the canonical storage unit).
 *   mm: 1
 *   cm: 10
 *   m:  1000
 *   in: 25.4
 *   ft: 304.8
 *   km: 1_000_000  (rare but defensible)
 */
const UNIT_TO_MM = {
    mm: 1, millimeter: 1, millimetre: 1, millimeters: 1, millimetres: 1,
    cm: 10, centimeter: 10, centimetre: 10, centimeters: 10, centimetres: 10,
    m:  1000, meter: 1000, metre: 1000, meters: 1000, metres: 1000,
    in: 25.4, inch: 25.4, inches: 25.4,
    ft: 304.8, foot: 304.8, feet: 304.8,
    km: 1_000_000
};

/**
 * Canonical role names exposed as a Set for fast membership checks.
 */
const CANONICAL_ROLES = new Set(Object.keys(AXIS_ALIASES));

/**
 * Resolve a user-typed or document-extracted label string to a canonical role.
 * Returns null when no alias matches. Multi-word labels are tried first, then
 * single-word, so 'mm thk' resolves to 'thickness' before 'mm' resolves to anything.
 */
function resolveRoleFromLabel(rawLabel) {
    if (!rawLabel) return null;
    const lower = String(rawLabel).toLowerCase().trim();

    // Direct hit
    if (ALIAS_TO_ROLE.has(lower)) return ALIAS_TO_ROLE.get(lower);

    // Strip parens/punctuation and retry
    const stripped = lower.replace(/[()\[\]{}.,:;=]/g, '').trim();
    if (stripped !== lower && ALIAS_TO_ROLE.has(stripped)) return ALIAS_TO_ROLE.get(stripped);

    // Try last word (handles 'overall length' → 'length')
    const lastWord = stripped.split(/\s+/).pop();
    if (lastWord && ALIAS_TO_ROLE.has(lastWord)) return ALIAS_TO_ROLE.get(lastWord);

    // Try first word (handles 'thk 2mm' → 'thickness')
    const firstWord = stripped.split(/\s+/)[0];
    if (firstWord && ALIAS_TO_ROLE.has(firstWord)) return ALIAS_TO_ROLE.get(firstWord);

    return null;
}

/**
 * Convert a raw value+unit pair to millimetres. Returns null when the unit is
 * unknown so the caller can decide whether to apply a default unit (typically 'mm'
 * for engineering documents).
 */
function toMillimetres(value, unit) {
    if (value == null || isNaN(value)) return null;
    if (!unit) return null;
    const u = String(unit).toLowerCase().replace(/\.$/, '');
    const factor = UNIT_TO_MM[u];
    return factor != null ? value * factor : null;
}

module.exports = {
    AXIS_ALIASES,
    ALIAS_TO_ROLE,
    DEFAULT_TOLERANCES,
    UNIT_TO_MM,
    CANONICAL_ROLES,
    resolveRoleFromLabel,
    toMillimetres
};
