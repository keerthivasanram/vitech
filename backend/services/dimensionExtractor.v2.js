'use strict';

/**
 * dimensionExtractor.v2 — Phase 1 of the dimension-aware retrieval architecture.
 *
 * Differences from v1 (./dimensionExtractor.js):
 *   1. Returns an ARRAY of dimensions, not a single {L,W,H} triple — multiple
 *      dimensions per text fragment are captured separately
 *   2. Each dimension carries an explicit ROLE (length/width/height/depth/
 *      diameter/thickness/radius) rather than collapsing everything into L/W/H
 *   3. Supports a wider alias set (NB, DN, OD, ID, Thk, gauge, mm-thk, ...)
 *   4. Supports imperial units (inch, foot) with silent conversion to mm
 *   5. Returns confidence per dimension so the storage layer can apply a threshold
 *
 * Public API:
 *   extractDimensions(text, opts?) → { dimensions: [...], raw_segments: [...] }
 *
 * Each dimension shape:
 *   {
 *     role:       'height' | 'length' | 'width' | 'depth' | 'diameter' | 'thickness' | 'radius',
 *     value_mm:   Number,    // canonical millimetres
 *     value_m:    Number,    // convenience
 *     raw_value:  String,    // "2.9"
 *     raw_unit:   String,    // "m" | "mm" | "cm" | "in" | "ft"
 *     raw_label:  String,    // "H" | "(H)" | "height" | "thk" | ...
 *     raw_text:   String,    // the exact substring matched
 *     span:       [start, end],
 *     confidence: 0.0-1.0,
 *     source:     'inline' | 'table' | 'ocr' | 'cad-export'
 *   }
 */

const {
    AXIS_ALIASES,
    ALIAS_TO_ROLE,
    UNIT_TO_MM,
    resolveRoleFromLabel,
    toMillimetres
} = require('../utils/dimensionAliases');

// ─── PRE-NORMALISATION ────────────────────────────────────────────────────────

/**
 * Fix common OCR artefacts and standardise unicode forms BEFORE pattern matching.
 * This is intentionally conservative — only replacements that are safe in
 * engineering-document context.
 */
function preNormalise(text) {
    if (!text) return '';
    return String(text)
        // Unicode standardisation
        .replace(/×/g, 'x')                           // multiplication sign
        .replace(/φ|Φ|ɸ/g, 'Ø')                      // various phi forms → Ø
        .replace(/′/g, "'")                           // prime → apostrophe (feet)
        .replace(/″|"/g, '"')                         // double prime → quote (inches)
        // OCR fixes — number/letter confusions inside numeric tokens
        .replace(/(\d)O(\d)/g, '$10$2')              // 2O00 → 2000
        .replace(/(\d)I(\d)/g, '$11$2')              // 20I0 → 2010
        .replace(/(?<=\d)l(?=\d)/g, '1')             // l between digits → 1
        .replace(/(\d)\s*[oO]\s*0/g, '$100')         // 2 O 0 → 200
        // 'mm' OCR'd as 'rnrn' or 'm m'
        .replace(/\brnrn\b/g, 'mm')
        .replace(/\bIVlm\b/gi, 'mm')
        .replace(/\bmrnm\b/gi, 'mm')
        // Collapse runs of whitespace but preserve newlines
        .replace(/[ \t]+/g, ' ');
}

// ─── PATTERN BUILDING ─────────────────────────────────────────────────────────

// Build a regex chunk that matches any alias from a role's alias list.
// Multi-word aliases are listed first so the engine prefers them.
function buildAliasPattern(role) {
    const aliases = (AXIS_ALIASES[role] || [])
        .slice()
        .sort((a, b) => b.length - a.length)   // longest first
        .map(a => a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    return aliases.join('|');
}

// Pre-compile per-role patterns ONCE at module load.
const LABEL_PATTERNS = {};
for (const role of Object.keys(AXIS_ALIASES)) {
    LABEL_PATTERNS[role] = buildAliasPattern(role);
}

const UNIT_PATTERN = '(?:mm|cm|m\\b|meters?\\b|metres?\\b|millimet(?:er|re)s?\\b|centimet(?:er|re)s?\\b|inch(?:es)?\\b|in\\b|ft\\b|feet\\b|foot\\b|km\\b)';
const VALUE_PATTERN = '\\d+(?:\\.\\d+)?';

// ─── INDIVIDUAL PASSES ────────────────────────────────────────────────────────

/**
 * Pass 2 — Labeled-form: <value><unit?>\s*\(?<label>\)?
 * Examples: "2.9m (H)", "225mm Ø", "12\" OD"
 * Confidence: 0.95 — explicit label adjacent to value.
 */
function passLabeledForm(text, candidates) {
    for (const [role, aliasPattern] of Object.entries(LABEL_PATTERNS)) {
        if (!aliasPattern) continue;
        const re = new RegExp(
            `(${VALUE_PATTERN})\\s*(${UNIT_PATTERN})?\\s*\\(?\\s*(${aliasPattern})\\s*\\)?`,
            'gi'
        );
        let m;
        while ((m = re.exec(text)) !== null) {
            const rawValue = m[1];
            const rawUnit  = m[2] || null;
            const rawLabel = m[3];
            // Reject when the "label" is actually a unit (e.g. "100 mm" would match "mm" alias for capacity)
            if (rawUnit && rawLabel && rawUnit.toLowerCase() === rawLabel.toLowerCase()) continue;
            // Reject when the value is suspiciously huge for the unit (>=10m as a single axis is unlikely)
            const value = parseFloat(rawValue);
            if (!isFinite(value)) continue;
            // Single-letter labels need their value tightly bound — e.g. "Hub5W" must not
            // become height=5 because "W" is glued to the digit. Accept when EITHER:
            //   (a) enclosed in parens, e.g. "5m (W)"
            //   (b) a whitespace separates the value/unit from the label AND the label sits
            //       at a token boundary (followed by whitespace/punctuation/end-of-string).
            // This unlocks the common "5m W" engineering form while still rejecting "5mW"
            // (ambiguous) and "Hub5W" (no separator).
            if (rawLabel.length === 1) {
                const enclosed = /\(/.test(m[0]) && /\)/.test(m[0]);
                const labelPos = m[0].lastIndexOf(rawLabel);
                const beforeChar = labelPos > 0 ? m[0][labelPos - 1] : '';
                const hasSpaceBeforeLabel = /\s/.test(beforeChar);
                const afterIdx = m.index + m[0].length;
                const charAfter = afterIdx < text.length ? text[afterIdx] : '';
                const isTokenEnd = !charAfter || /[\s,;:.()\[\]\-/\\!?'"]/.test(charAfter);
                if (!enclosed && !(hasSpaceBeforeLabel && isTokenEnd)) continue;
            }
            candidates.push({
                role,
                rawValue, rawUnit, rawLabel,
                rawText: m[0],
                span:    [m.index, m.index + m[0].length],
                confidence: 0.95,
                source: 'inline'
            });
        }
    }
}

/**
 * Pass 3 — Reverse-labeled: <label>[:\s=-]+<value><unit?>
 * Examples: "height: 2.9m", "thk 2mm", "dia 225", "Ø225"
 *
 * Word boundaries are NOT used because some aliases are non-word characters
 * (Ø, φ) and `\b` doesn't fire next to them. Instead we use a lookbehind for
 * "start of token" (whitespace, punctuation, or string start).
 * Confidence: 0.90.
 */
function passReverseLabeled(text, candidates) {
    for (const [role, aliasPattern] of Object.entries(LABEL_PATTERNS)) {
        if (!aliasPattern) continue;
        const re = new RegExp(
            `(?:^|[\\s,;:()\\-/])(${aliasPattern})\\s*[:=\\-–—]?\\s*(${VALUE_PATTERN})\\s*(${UNIT_PATTERN})?`,
            'gi'
        );
        let m;
        while ((m = re.exec(text)) !== null) {
            const rawLabel = m[1];
            const rawValue = m[2];
            const rawUnit  = m[3] || null;
            // Symbolic aliases (Ø, φ) bypass the single-letter check. For other single-letter
            // labels (L, W, H, D), the regex already requires preceding whitespace/punctuation
            // via the lookbehind, AND the value must immediately follow (digit-first). So
            // "W 5m" / "W: 5m" / "W=5m" pass naturally. We only reject when the label is
            // immediately glued to a letter (e.g. "Wax 5m" wouldn't reach here anyway because
            // the value pattern requires a digit, but be defensive against ambiguous matches).
            const isSymbolic = /^[ØφΦ]$/.test(rawLabel);
            if (rawLabel.length === 1 && !isSymbolic) {
                const matchStart = m.index + (m[0].length - m[0].replace(/^[\s,;:()\-/]+/, '').length);
                // The char immediately AFTER the label (before any separator/value)
                const labelEndPos = matchStart + rawLabel.length;
                const charAfterLabel = labelEndPos < text.length ? text[labelEndPos] : '';
                // Accept when label is followed by whitespace, separator, or value-start (digit)
                const validNext = !charAfterLabel || /[\s:=\-–—()\d]/.test(charAfterLabel);
                if (!validNext) continue;
            }
            // Reject when alias is actually a unit (e.g. "100 m" matched as length="100 m")
            if (rawUnit && rawLabel.toLowerCase() === rawUnit.toLowerCase()) continue;
            candidates.push({
                role,
                rawValue, rawUnit, rawLabel,
                rawText: m[0].replace(/^[\s,;:()\-/]+/, ''),  // strip the lookbehind char
                span:    [m.index + (m[0].length - m[0].replace(/^[\s,;:()\-/]+/, '').length), m.index + m[0].length],
                confidence: 0.90,
                source: 'inline'
            });
        }
    }
}

/**
 * Pass 4 — Imperial-only (value followed by imperial unit marker, no role label).
 * Treated as 'length' if no other context. Confidence: 0.55 (low because role unknown).
 *
 * The quote/apostrophe variants don't use \b (they're non-word chars). For the
 * letter forms (in, ft, inches, feet) we DO require a word boundary so we don't
 * match "ingredient" or "inside".
 */
function passImperial(text, candidates) {
    // Quote forms (no \b)
    const reQuote = /(\d+(?:\.\d+)?)\s*("|″|')/g;
    let m;
    while ((m = reQuote.exec(text)) !== null) {
        const rawValue = m[1];
        const rawUnit  = /['′]/.test(m[2]) ? 'ft' : 'in';
        candidates.push({
            role: 'length', rawValue, rawUnit, rawLabel: m[2],
            rawText: m[0], span: [m.index, m.index + m[0].length],
            confidence: 0.55, source: 'inline'
        });
    }
    // Letter forms (with \b)
    const reLetter = /(\d+(?:\.\d+)?)\s*(in|inches|inch|ft|feet|foot)\b/gi;
    while ((m = reLetter.exec(text)) !== null) {
        const rawValue = m[1];
        const u = m[2].toLowerCase();
        const rawUnit = u.startsWith('ft') || u.startsWith('foot') || u === 'feet' ? 'ft' : 'in';
        candidates.push({
            role: 'length', rawValue, rawUnit, rawLabel: m[2],
            rawText: m[0], span: [m.index, m.index + m[0].length],
            confidence: 0.55, source: 'inline'
        });
    }
}

/**
 * Pass 5 — Triple-axis: <v1>x<v2>x<v3> with optional labels per value.
 * Examples: "4m x 2m x 3m", "4(L) x 2(W) x 3(H)", "400 x 200 x 150"
 * Heuristic L×W×H ordering when no labels.
 */
function passTripleAxis(text, candidates) {
    // Build one-or-two-or-three value sequence with optional unit/label per value
    const valPart = `(${VALUE_PATTERN})\\s*(${UNIT_PATTERN})?\\s*(?:\\(\\s*([lwhdLWHD])\\s*\\))?`;
    const sep = '\\s*[xX×*]\\s*';
    const re = new RegExp(`${valPart}${sep}${valPart}(?:${sep}${valPart})?`, 'g');
    let m;
    while ((m = re.exec(text)) !== null) {
        const triples = [
            { v: m[1], u: m[2] || null, lbl: m[3] || null },
            { v: m[4], u: m[5] || null, lbl: m[6] || null },
            m[7] ? { v: m[7], u: m[8] || null, lbl: m[9] || null } : null
        ].filter(Boolean);
        if (triples.length < 2) continue;

        // Unit propagation: if any value has an explicit unit, propagate it to siblings
        // that don't. "4 x 2 x 3m" should be 4m x 2m x 3m, not 4mm x 2mm x 3000mm.
        const explicitUnit = triples.find(t => t.u)?.u;
        if (explicitUnit) {
            triples.forEach(t => { if (!t.u) t.u = explicitUnit; });
        }

        // If labels present, use them; if not, fall back to L→W→H ordering
        const orderRoles = ['length', 'width', 'height'];
        triples.forEach((t, i) => {
            const role = t.lbl ? resolveRoleFromLabel(t.lbl) : orderRoles[i] || 'length';
            if (!role) return;
            candidates.push({
                role,
                rawValue: t.v,
                rawUnit:  t.u,
                rawLabel: t.lbl || `pos:${i}`,
                rawText:  m[0],
                span:     [m.index, m.index + m[0].length],
                confidence: t.lbl ? 0.85 : 0.65,    // labelled → higher confidence
                source: 'inline'
            });
        });
    }
}

/**
 * Pass 6 — Specialty: NB, DN, Schedule
 *   "500 NB" → diameter=500
 *   "DN200"  → diameter=200
 *   "Schedule 40" → ignored
 */
function passSpecialty(text, candidates) {
    // NB suffix
    const nbRe = /(\d+(?:\.\d+)?)\s*NB\b/gi;
    let m;
    while ((m = nbRe.exec(text)) !== null) {
        candidates.push({
            role: 'diameter', rawValue: m[1], rawUnit: 'mm', rawLabel: 'NB',
            rawText: m[0], span: [m.index, m.index + m[0].length],
            confidence: 0.90, source: 'inline'
        });
    }
    // DN prefix
    const dnRe = /\bDN\s*(\d+(?:\.\d+)?)/gi;
    while ((m = dnRe.exec(text)) !== null) {
        candidates.push({
            role: 'diameter', rawValue: m[1], rawUnit: 'mm', rawLabel: 'DN',
            rawText: m[0], span: [m.index, m.index + m[0].length],
            confidence: 0.90, source: 'inline'
        });
    }
    // Schedule (just skip — record as a non-dim marker if needed later)
}

// ─── UNIT PROPAGATION ────────────────────────────────────────────────────────

/**
 * Propagate explicit units across nearby unitless candidates. Two candidates
 * are "siblings" when their spans are within 80 characters of each other —
 * typically the same spec line or table row.
 */
function propagateUnits(candidates) {
    if (candidates.length < 2) return;
    const PROXIMITY = 80;
    // For each unitless candidate, find a sibling with a unit
    for (const c of candidates) {
        if (c.rawUnit) continue;
        const sibling = candidates.find(o =>
            o !== c && o.rawUnit &&
            Math.abs((o.span?.[0] ?? 0) - (c.span?.[0] ?? 0)) <= PROXIMITY
        );
        if (sibling) {
            c.rawUnit = sibling.rawUnit;
            c.unit_inferred = true;
        }
    }
}

// ─── DEDUPLICATION + SANITY ──────────────────────────────────────────────────

/**
 * Merge overlapping spans — prefer higher confidence. Two candidates overlap
 * when their span ranges intersect.
 */
function deduplicate(candidates) {
    if (candidates.length <= 1) return candidates;
    // Sort by start position
    candidates.sort((a, b) => a.span[0] - b.span[0] || b.confidence - a.confidence);
    const kept = [];
    for (const c of candidates) {
        const overlap = kept.find(k =>
            // Spans intersect AND same role (different roles in same span are valid — e.g. "Ø225 thk 2mm")
            !(c.span[1] <= k.span[0] || c.span[0] >= k.span[1]) && c.role === k.role
        );
        if (!overlap) kept.push(c);
        else if (c.confidence > overlap.confidence) {
            const idx = kept.indexOf(overlap);
            kept[idx] = c;
        }
    }
    return kept;
}

/**
 * Drop physically impossible values. For engineering equipment:
 *   length > 100m  → almost certainly mm misread as m
 *   thickness > 100mm → likely a different dimension
 *   diameter > 5000mm → outside typical pipe/duct range
 */
function applySanityFilter(candidates) {
    return candidates.filter(c => {
        const mm = c.value_mm;
        if (mm == null) return false;
        if (c.role === 'thickness' && mm > 200) return false;
        if (c.role === 'diameter' && mm > 10000) return false;
        if ((c.role === 'length' || c.role === 'width' || c.role === 'height' || c.role === 'depth') && mm > 100000) return false;
        if (mm <= 0) return false;
        return true;
    });
}

/**
 * Resolve value+unit → millimetres. If unit absent, fall back to the document
 * default. For engineering specs, 'mm' is the safe default for small values (<100)
 * and 'm' for larger (>=100) — but only when no unit was explicit.
 */
function normaliseValue(c, defaultUnit) {
    const value = parseFloat(c.rawValue);
    if (!isFinite(value)) { c.value_mm = null; return; }
    let unit = (c.rawUnit || '').toLowerCase().replace(/\.$/, '');
    if (!unit) {
        // Smart default: small values are likely mm, large likely m
        unit = value >= 100 ? 'mm' : (defaultUnit || 'mm');
    }
    const mm = toMillimetres(value, unit);
    if (mm == null) {
        // Fallback to assuming mm
        c.value_mm = value;
        c.value_m  = value / 1000;
        c.raw_unit_inferred = true;
    } else {
        c.value_mm = mm;
        c.value_m  = mm / 1000;
    }
}

// ─── PUBLIC API ───────────────────────────────────────────────────────────────

/**
 * Extract all dimensions from a text fragment.
 *
 * @param {string} text — chunk text, OCR output, table cell value, etc.
 * @param {object} opts
 *   - defaultUnit:        'mm' | 'm'  (when value has no explicit unit)
 *   - source:             'inline' | 'table' | 'ocr' | 'cad-export'
 *   - minConfidence:      number (default 0)  — drop dimensions below this score
 * @returns {{ dimensions: object[], raw_segments: string[] }}
 */
function extractDimensions(text, opts = {}) {
    const { defaultUnit = 'mm', source = 'inline', minConfidence = 0 } = opts;
    if (!text || typeof text !== 'string') return { dimensions: [], raw_segments: [] };

    const normalised = preNormalise(text);
    const candidates = [];

    // Run passes in order — later passes act as fallback only when earlier ones
    // didn't claim the span (the deduplicate step enforces this implicitly).
    passLabeledForm  (normalised, candidates);
    passReverseLabeled(normalised, candidates);
    passSpecialty    (normalised, candidates);
    passImperial     (normalised, candidates);
    passTripleAxis   (normalised, candidates);

    // Stamp source
    for (const c of candidates) c.source = c.source || source;

    // Context-aware unit inference: candidates within 80 chars of each other are
    // likely siblings (same dim line). If some have explicit units and others
    // don't, propagate the explicit unit. Prevents "4.00 (L) ... 2.9 meters (H)"
    // from parsing L as 4mm while H is 2900mm.
    propagateUnits(candidates);

    // Resolve values to mm
    for (const c of candidates) normaliseValue(c, defaultUnit);

    // Dedupe overlapping same-role candidates (prefer higher confidence)
    const deduped = deduplicate(candidates);

    // Drop physically impossible values
    const sane = applySanityFilter(deduped);

    // Apply confidence threshold + shape the public output
    const dimensions = sane
        .filter(c => c.confidence >= minConfidence)
        .map(c => ({
            role:       c.role,
            value_mm:   Math.round(c.value_mm * 100) / 100,
            value_m:    Math.round(c.value_m * 1000) / 1000,
            raw_value:  c.rawValue,
            raw_unit:   c.rawUnit,
            raw_label:  c.rawLabel,
            raw_text:   c.rawText,
            span:       c.span,
            confidence: c.confidence,
            source:     c.source
        }));

    return {
        dimensions,
        raw_segments: dimensions.map(d => d.raw_text)
    };
}

module.exports = { extractDimensions, preNormalise };
