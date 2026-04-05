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

function parseDimensions(input) {
    if (!input) return null;
    try {
        let text = input.trim();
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
         * 1. Value then Label: "2000 mm L"
         * 2. Label then Value: "L 2000 mm"
         */
        const labelPriorityPattern = /\b([LWHlwh])\s*[:\s]*(\d+(?:\.\d+)?)\s*(mm|cm|m)?\b|\b(\d+(?:\.\d+)?)\s*(mm|cm|m)?\s*([LWHlwh])\b/gi;
        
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

                if (label === 'L') dims.L = parseUnit(val, unit);
                if (label === 'W') dims.W = parseUnit(val, unit);
                if (label === 'H') dims.H = parseUnit(val, unit);
                
                matchIndices.push({ start: match.index, end: match.index + match[0].length });
                found = true;
            }
        }

        // Fallback for standard "LxWxH" without explicit L/W/H labels if labelPriority fails
        if (!found) {
            const standardPattern = /(\d+(?:\.\d+)?)\s*(mm|cm|m)?\s*(?:\s*[x*×]\s*)(\d+(?:\.\d+)?)\s*(mm|cm|m)?\s*(?:\s*[x*×]\s*)?(\d+(?:\.\d+)?)\s*(mm|cm|m)?/i;
            let match = text.match(standardPattern);
            if (match) {
                dims.L = parseUnit(match[1], match[2] || globalUnit);
                dims.W = parseUnit(match[3], match[4] || globalUnit);
                dims.H = match[5] ? parseUnit(match[5], match[6] || globalUnit) : null;
                
                matchIndices.push({ start: match.index, end: match.index + match[0].length });
                found = true;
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

module.exports = { parseDimensions, extractIndustrialMetadata };
