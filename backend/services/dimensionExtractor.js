/**
 * Service to extract structured dimensions (L, W, H) and industrial metadata from text.
 * Normalized to METERS for consistent search logic.
 */

const INDUSTRIAL_KEYWORDS = [
    'PAINT BOOTH', 'HOT AIR OVEN', 'POWDER COATING BOOTH', 'POWDER RECOVERY SYSTEM',
    'PRETREATMENT', 'SCRUBBER', 'OVER HEAD CONVEYOR', 'AIR SUPPLY UNIT', 'ASU',
    'DUST COLLECTOR', 'DUST COLLECTION SYSTEM', 'HAG BOX', 'COMBUSTION CHAMBER', 
    'FUME EXTRACTION SYSTEM', 'MATERIAL HANDLING SYSTEM', 'HOIST', 'FLAME PROOF HOIST', 
    'CRANE', 'TROLLEY', 'FILTER PRESS', 'GRATINGS', 'TECHNICAL SPECIFICATION', 
    'TECHNO COMMERCIAL OFFER', 'TECHNO-COMMERCIAL OFFER', 'GA DRAWING', 'GA LAYOUT', 
    'OFFER', 'RECOVERY SYSTEM', 'AIR HANDLING UNIT', 'AHU', 'FRESH AIR SUPPLY UNIT',
    'AIR AGITATION', 'DRY SCRUBBER', 'WET SCRUBBER', 'ACTIVATED CARBON DRY SCRUBBER', 
    'TROLLEY CONVEYOR', 'FLOOR CONVEYOR', 'WATER CURTAIN'
];

const SUB_TYPES = [
    'Side Draft', 'Cross Draft', 'Down Draft', 'Side Draught', 'Cross Draught', 'Down Draught',
    'Conveyorised', 'Camel Back', 'Batch', 'Paint Drying Oven', 'Powder Curing Oven', 'Baking Oven',
    'LPG Fired Burner', 'Gas Fired Burner', 'Electrical heaters', 'Powder Coating Gun',
    'Spray type', 'Dip type', 'Hoist Structure', 'Air Agitation', 'Tanks', 'Heater', 'Oil Skimmer', 
    'Burner', 'Fume Exhaust', 'Header Pipe', 'Ricer Pipe', 'Ss Housing', 'TRANSPORTER',
    'WET TYPE', 'DRY TYPE', 'DRY SCRUBBER', 'WET SCRUBBER', 'Activated Carbon Dry Scrubber', 'Activated Carbon',
    'Pall Rings', 'Mist Eliminator', 'TROLLEY CONVEYOR', 'FLOOR CONVEYOR', 'Water Curtain', 'Filters', 
    'Blower', 'Motor', 'Circulation Pump', 'Baffle', 'Paper Filters', 'Activated Carbon Filter'
];

function extractIndustrialMetadata(text) {
    if (!text) return {};
    const upperText = text.toUpperCase();
    
    // Find Machine Category
    const category = INDUSTRIAL_KEYWORDS.find(kw => upperText.includes(kw));

    // Find Power (HP)
    const hpMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:HP|hp|Horsepower|Horse Power)/);
    const power_hp = hpMatch ? parseFloat(hpMatch[1]) : null;

    // Find Model/Sub-type
    const subType = SUB_TYPES.find(st => text.toLowerCase().includes(st.toLowerCase()));

    return {
        machine_category: category || 'General Equipment',
        power_hp,
        technical_model: subType || null
    };
}

/**
 * Standardizes units to METERS.
 */
function parseUnit(val, unit, globalUnit = 'm') {
    let v = parseFloat(val);
    let strUnit = (unit || globalUnit || 'm').toLowerCase();
    
    // Industrial heuristic: If they type "2000 m", it's physically impossible for standard machinery (2 km). They meant mm.
    if (v >= 100 && strUnit === 'm') {
        strUnit = 'mm';
        console.log(`[DIMENSIONS] Auto-corrected ${v}m to mm (physical tolerance).`);
    }

    if (strUnit === 'mm') return v / 1000;
    if (strUnit === 'cm') return v / 100;
    if (strUnit === 'm') return v;
    return v; // default to meters
}

function normalizeOcr(text) {
    return text
        .replace(/(?<=\d)O(?=\d)/g, '0')        // 2O00 → 2000 (letter O between digits)
        .replace(/(?<!\w)O(?=\d)/g, '0')         // O400 at word start → 0400
        .replace(/(?<=\d)I(?=\s|[x×*\]])/g, '1') // 200I → 2001 before separator
        .replace(/(?<!\w)l(?=\d)/g, '1');         // l500 → 1500 (lowercase L before digit)
}

function parseDimensions(input) {
    if (!input) return null;
    try {
        let text = normalizeOcr(input.trim());

        // Normalize spelled-out unit names and Unicode dashes before any pattern matching
        text = text
            .replace(/[–—]/g, ' ')                          // en/em dash → space
            .replace(/\bmeters?\b|\bmetres?\b/gi, 'm')                // meter/metre → m
            .replace(/\bmillimeters?\b|\bmillimetres?\b/gi, 'mm')     // millimeter → mm
            .replace(/\bcentimeters?\b|\bcentimetres?\b/gi, 'cm');    // centimeter → cm

        let dims = { L: null, W: null, H: null };
        let found = false;
        let matchIndices = [];

        // Detect global unit
        let globalUnit = 'm';
        const lowerText = text.toLowerCase();
        if (lowerText.includes('mm')) globalUnit = 'mm';
        else if (lowerText.includes('cm')) globalUnit = 'cm';
        else if (/(?:^|[^a-z])m(?:$|[^a-z])/.test(lowerText)) globalUnit = 'm';
        else {
            const numCheck = text.match(/(\d+(?:\.\d+)?)/g);
            if (numCheck && numCheck.some(n => parseFloat(n) > 10)) {
                globalUnit = 'mm';
            }
        }

        /**
         * Label-Priority Regex:
         * 1. Label then Value: "L 2000 mm"
         * 2. Value then Label: "2000 mm L", "1.5 (L)", "~2.1 m (H)"
         * D (Depth) treated as W (Width). ~ tilde prefix for approximates ignored.
         */
        const labelPriorityPattern =
            /\b([LWHDlwhd])\s*[:\s]*~?(\d+(?:\.\d+)?)\s*(mm|cm|m)?|~?(\d+(?:\.\d+)?)\s*(mm|cm|m)?\s*\(?\s*([LWHDlwhd])\s*\)?(?!\w)/gi;

        let labelMatches = [...text.matchAll(labelPriorityPattern)];
        if (labelMatches.length > 0) {
            for (const match of labelMatches) {
                // If group 1 exists, it's [Label, Value, Unit]
                // If group 4 exists, it's [Value, Unit, Label]
                let label, val, unit;
                if (match[1]) {
                    label = match[1].toUpperCase();
                    val = match[2];
                    unit = match[3] || globalUnit;
                } else {
                    val = match[4];
                    unit = match[5] || globalUnit;
                    label = match[6].toUpperCase();
                }

                // D (Depth) maps to the first unset axis so it doesn't overwrite an already-found value.
                // "H x W x D" → D becomes L (depth = length in industrial context).
                if (label === 'D') {
                    if (dims.L === null)      label = 'L';
                    else if (dims.W === null) label = 'W';
                    else if (dims.H === null) label = 'H';
                    else { matchIndices.push({ start: match.index, end: match.index + match[0].length }); found = true; continue; }
                }

                if (label === 'L') dims.L = parseUnit(val, unit);
                if (label === 'W') dims.W = parseUnit(val, unit);
                if (label === 'H') dims.H = parseUnit(val, unit);
                
                matchIndices.push({ start: match.index, end: match.index + match[0].length });
                found = true;
            }
        }

        // Word-labeled single-axis: "Length: 38m", "Overall booth width = 2.5m", "height – 3 meters"
        // Runs after explicit L/W/H shorthand labels so it only fills still-null axes.
        // Also catches postnominal forms: "38m long", "2.5m wide", "3m tall".
        {
            const wordDefs = [
                {
                    axis: 'L',
                    pre:  /\b(?:overall\s+)?(?:booth\s+)?(?:length|depth|longitudinal|span|long)\s*[=:\-–—]?\s*~?(\d+(?:\.\d+)?)\s*(mm|cm|m)?\b/gi,
                    post: /\b(\d+(?:\.\d+)?)\s*(mm|cm|m)\s+(?:long(?:itudinal)?|length|depth)\b/gi,
                },
                {
                    axis: 'W',
                    pre:  /\b(?:overall\s+)?(?:booth\s+)?(?:width|breadth)\s*[=:\-–—]?\s*~?(\d+(?:\.\d+)?)\s*(mm|cm|m)?\b/gi,
                    post: /\b(\d+(?:\.\d+)?)\s*(mm|cm|m)\s+(?:wide|width|breadth)\b/gi,
                },
                {
                    axis: 'H',
                    pre:  /\b(?:overall\s+)?(?:booth\s+)?(?:height|clearance|vertical)\s*[=:\-–—]?\s*~?(\d+(?:\.\d+)?)\s*(mm|cm|m)?\b/gi,
                    post: /\b(\d+(?:\.\d+)?)\s*(mm|cm|m)\s+(?:tall|high|height|clearance)\b/gi,
                },
            ];
            for (const { axis, pre, post } of wordDefs) {
                if (dims[axis] !== null) continue;
                for (const pat of [pre, post]) {
                    const m = pat.exec(text);
                    if (m) {
                        dims[axis] = parseUnit(m[1], m[2] || globalUnit);
                        matchIndices.push({ start: m.index, end: m.index + m[0].length });
                        found = true;
                        break;
                    }
                }
            }
        }

        // Hybrid recovery: label-priority found L+W but H is still null.
        // Handles "2000 m L x 1000 W X 500 mm" where the 3rd value has no "H" label.
        // Look for an unlabeled number immediately after the last labeled match, separated by x/×/*.
        if (found && dims.H === null && dims.L !== null && dims.W !== null && matchIndices.length > 0) {
            const lastMatchEnd = Math.max(...matchIndices.map(m => m.end));
            const remaining = text.slice(lastMatchEnd);
            const unlabeled = remaining.match(/^\s*[x*×]\s*(\d+(?:\.\d+)?)\s*(mm|cm|m)?/i);
            if (unlabeled) {
                dims.H = parseUnit(unlabeled[1], unlabeled[2] || globalUnit);
                matchIndices.push({ start: lastMatchEnd, end: lastMatchEnd + unlabeled[0].length });
            }
        }

        // Fallback: pure number sequence "NxN" or "NxNxN" (2 or 3 numbers joined by x/×/*)
        if (!found) {
            // 3rd number+separator is fully optional — handles both 2D and 3D
            const standardPattern = /(\d+(?:\.\d+)?)\s*(mm|cm|m)?\s*[x*×]\s*(\d+(?:\.\d+)?)\s*(mm|cm|m)?(?:\s*[x*×]\s*(\d+(?:\.\d+)?)\s*(mm|cm|m)?)?/i;
            const match = text.match(standardPattern);
            if (match) {
                dims.L = parseUnit(match[1], match[2] || globalUnit);
                dims.W = parseUnit(match[3], match[4] || globalUnit);
                dims.H = match[5] ? parseUnit(match[5], match[6] || globalUnit) : null;
                matchIndices.push({ start: match.index, end: match.index + match[0].length });
                found = true;
            }
        }

        // Diameter / Radius extraction (φ60mm, Ø60, dia 60mm, D=60, R=500mm, radius 500)
        if (!dims.diameter) {
            const diaPatterns = [
                /(?:φ|Ø|dia\.?\s+|diameter\s+|D\s*=\s*)(\d+(?:\.\d+)?)\s*(mm|cm|m)?/i,
                /(?:R\s*=\s*|radius\s+)(\d+(?:\.\d+)?)\s*(mm|cm|m)?/i,
            ];
            for (const p of diaPatterns) {
                const m = text.match(p);
                if (m) {
                    dims.diameter = parseUnit(m[1], m[2] || globalUnit);
                    matchIndices.push({ start: m.index, end: m.index + m[0].length });
                    found = true;
                    break;
                }
            }
        }

        if (found) {
            // Reconstruct the full matchString covering all individual bits
            if (matchIndices.length > 0) {
                 const start = Math.min(...matchIndices.map(m => m.start));
                 const end = Math.max(...matchIndices.map(m => m.end));
                 dims.matchString = text.substring(start, end);
            }
            return dims;
        }

        return null;
    } catch (e) {
        console.warn("[DIMENSIONS_ERROR]", e.message);
        return null;
    }
}

module.exports = { parseDimensions, extractIndustrialMetadata, normalizeOcr };
