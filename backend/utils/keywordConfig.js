/**
 * Domain-specific Keyword Configuration for Industrial Search.
 * Covers all 24 main equipment categories with sub-types and component synonyms.
 */

const PRODUCT_MAP = {
    'PAINT BOOTH': [
        'SPRAY BOOTH', 'PAINTING BOOTH', 'PAINTING PLANT', 'PAINT SHOP', 'ENCLOSURE',
        'AIRLESS SPRAY', 'WET TYPE BOOTH', 'DRY TYPE BOOTH', 'WATER WALL BOOTH',
        'WATER CURTAIN BOOTH', 'SIDE DRAFT', 'CROSS DRAFT', 'DOWN DRAFT',
        'SIDE DRAUGHT', 'CROSS DRAUGHT', 'DOWN DRAUGHT',
        'WATER CURTAIN', 'PAPER FILTERS', 'BAFFLE', 'CIRCULATION PUMP'
    ],
    'HOT AIR OVEN': [
        'HEATING CHAMBER', 'DRYING OVEN', 'CURING OVEN', 'BAKING OVEN',
        'LPG BURNER', 'GAS FIRED BURNER', 'LPG FIRED BURNER', 'ELECTRICAL HEATERS',
        'PAINT DRYING OVEN', 'POWDER CURING OVEN', 'CONVEYORISED OVEN',
        'CAMEL BACK OVEN', 'BATCH OVEN', 'HEAT TREATMENT OVEN'
    ],
    'POWDER COATING BOOTH': [
        'POWDER PLANT', 'POWDER BOOTH', 'POWDER CURING', 'POWDER COATING GUN',
        'COATING GUN', 'CONVEYORISED POWDER', 'BATCH POWDER COATING',
        'ELECTROSTATIC POWDER', 'FLUIDISED BED'
    ],
    'POWDER RECOVERY SYSTEM': [
        'RECOVERY SYSTEM', 'POWDER RECOVERY', 'CYCLONE RECOVERY',
        'POWDER COLLECTOR', 'SIEVE UNIT', 'VIRGIN POWDER', 'RECLAIM SYSTEM'
    ],
    'PRETREATMENT': [
        'SURFACE TREATMENT', '7 TANK PROCESS', 'DEGREASING', 'PHOSPHATING',
        'SPRAY PRETREATMENT', 'DIP PRETREATMENT', 'SPRAY TYPE', 'DIP TYPE',
        'HOIST STRUCTURE', 'AIR AGITATION', 'OIL SKIMMER', 'FUME EXHAUST',
        'HEADER PIPE', 'RISER PIPE', 'SS HOUSING', 'FILTER PRESS',
        'TUNNEL PRETREATMENT', 'TRANSPORTER', 'WASHING SYSTEM',
        'ZINC PHOSPHATING', 'IRON PHOSPHATING', 'CHROMATING', 'PASSIVATION'
    ],
    'SCRUBBER': [
        'FUME EXTRACTION', 'WET SCRUBBER', 'DRY SCRUBBER', 'POLLUTION CONTROL',
        'EMISSION CONTROL', 'ACTIVATED CARBON', 'PALL RINGS', 'MIST ELIMINATOR',
        'ACTIVATED CARBON FILTER', 'ACTIVATED CARBON DRY SCRUBBER', 'AIR WASHER'
    ],
    'OVER HEAD CONVEYOR': [
        'OVERHEAD CONVEYOR', 'OHC', 'TROLLEY CONVEYOR', 'FLOOR CONVEYOR',
        'MATERIAL HANDLING CONVEYOR', 'I-BEAM CONVEYOR', 'POWER AND FREE CONVEYOR',
        'ENCLOSED TRACK CONVEYOR', 'MONORAIL CONVEYOR'
    ],
    'AIR SUPPLY UNIT': [
        'ASU', 'AHU', 'AIR HANDLING UNIT', 'FRESH AIR SUPPLY UNIT',
        'FRESH AIR SUPPLY', 'VENTILATION UNIT', 'MAKEUP AIR UNIT',
        'AIR HANDLING', 'SUPPLY AIR FAN'
    ],
    'DUST COLLECTOR': [
        'DUST EXTRACTION', 'BAG FILTER', 'CYCLONE SEPARATOR', 'POLLUTION SYSTEM',
        'DUST COLLECTION SYSTEM', 'PULSE JET DUST COLLECTOR', 'CARTRIDGE FILTER',
        'SUCTION SYSTEM', 'INDUSTRIAL VACUUM'
    ],
    'HAG BOX': [
        'HOT AIR GENERATOR', 'COMBUSTION CHAMBER', 'HEAT EXCHANGER', 'HAG',
        'DIRECT FIRED HEATER', 'INDIRECT FIRED HEATER'
    ],
    'FUME EXTRACTION SYSTEM': [
        'FUME EXHAUST', 'FUME EXTRACTOR', 'EXHAUST SYSTEM', 'VENTILATION SYSTEM',
        'FUME HOOD', 'CANOPY HOOD', 'EXTRACTION UNIT'
    ],
    'MATERIAL HANDLING SYSTEM': [
        'MATERIAL HANDLING', 'LOADING SYSTEM', 'UNLOADING SYSTEM',
        'WORK PIECE HANDLING', 'JIGS AND FIXTURES', 'MONORAIL SYSTEM'
    ],
    'HOIST': [
        'ELECTRIC HOIST', 'MANUAL HOIST', 'CHAIN HOIST', 'WIRE ROPE HOIST',
        'CHAIN PULLEY BLOCK', 'CPB'
    ],
    'FLAME PROOF HOIST': [
        'FLAMEPROOF HOIST', 'EX HOIST', 'EXPLOSION PROOF HOIST', 'ATEX HOIST',
        'HAZARDOUS AREA HOIST', 'FLAME PROOF'
    ],
    'CRANE': [
        'EOT CRANE', 'OVERHEAD CRANE', 'JIB CRANE', 'GANTRY CRANE',
        'WALL CRANE', 'GOLIATH CRANE', 'UNDERSLUNG CRANE', 'BRIDGE CRANE'
    ],
    'TROLLEY': [
        'MANUAL TROLLEY', 'ELECTRIC TROLLEY', 'TRANSFER TROLLEY',
        'TRANSFER CAR', 'SHUTTLE CAR', 'RAIL TROLLEY'
    ],
    'FILTER PRESS': [
        'PLATE FILTER', 'CHAMBER FILTER PRESS', 'SLUDGE FILTER', 'PRESS FILTER',
        'DEWATERING PRESS', 'MEMBRANE FILTER PRESS'
    ],
    'GRATINGS': [
        'GRATING', 'FLOOR GRATING', 'STEEL GRATING', 'FRP GRATING',
        'BAR GRATING', 'SERRATED GRATING', 'MOLDED GRATING'
    ]
};

const DOC_TYPES = {
    'GA DRAWING': [
        'GA LAYOUT', 'GENERAL ARRANGEMENT', 'DRAWING', 'LAYOUT PLAN', 'GAD', 'GA',
        'PLAN VIEW', 'ELEVATION DRAWING', 'ISOMETRIC'
    ],
    'OFFER': [
        'TECHNO COMMERCIAL', 'TECHNO-COMMERCIAL', 'QUOTATION', 'PROPOSAL',
        'COMMERCIAL OFFER', 'PRICE LIST', 'COMMERCIAL QUOTE', 'BUDGETARY OFFER'
    ],
    'TECHNICAL SPECIFICATION': [
        'TECH SPEC', 'DATASHEET', 'FEATURES', 'SPECIFICATION SHEET',
        'TECHNICAL DETAILS', 'TECH SPECIFICATION', 'EQUIPMENT SPECIFICATION'
    ]
};

const COMPANY_LIST = [
    'BAKER HUGHES', 'SURIN AUTOMOTIVES', 'ASHOK LEYLAND', 'FORCE MOTORS',
    'BHARAT GEARS', 'YONEX', 'ELGI', 'BLIX', 'KOBELCO',
    'RELIANCE', 'TATA', 'MARUTI', 'MAHINDRA', 'VOLTEX', 'VITECH', 'SURIN',
    'TOYOTA', 'HONDA', 'HYUNDAI', 'FORD', 'BAJAJ', 'HERO', 'TVS',
    'TCS', 'EICHER'
];

const EQUIPMENT_COMPANIONS = {
    'PAINT BOOTH': [
        'DUST COLLECTOR', 'FUME EXTRACTION SYSTEM', 'OVER HEAD CONVEYOR',
        'AIR SUPPLY UNIT', 'SCRUBBER', 'EXHAUST FAN', 'EXHAUST DUCT'
    ],
    'POWDER COATING BOOTH': [
        'POWDER RECOVERY SYSTEM', 'DUST COLLECTOR', 'OVER HEAD CONVEYOR',
        'AIR SUPPLY UNIT', 'EXHAUST FAN'
    ],
    'HOT AIR OVEN': [
        'AIR SUPPLY UNIT', 'DUST COLLECTOR', 'OVER HEAD CONVEYOR', 'BURNER'
    ],
    'PRETREATMENT': [
        'FILTER PRESS', 'SCRUBBER', 'FUME EXTRACTION SYSTEM', 'HOIST'
    ],
    'SCRUBBER': [
        'FUME EXTRACTION SYSTEM', 'DUST COLLECTOR'
    ],
};

const COMPOUND_EXPANSIONS = {
    'paintbooth':          'paint booth',
    'spraybooth':          'spray booth',
    'spraybooths':         'spray booth',
    'paintingbooth':       'paint booth',
    'paintshop':           'paint shop',
    'paintingplant':       'painting plant',
    'powdercoating':       'powder coating',
    'powdercoatingbooth':  'powder coating booth',
    'powderbooth':         'powder booth',
    'powdercuring':        'powder curing',
    'powderrecovery':      'powder recovery',
    'dustcollector':       'dust collector',
    'dustcollection':      'dust collection',
    'dustextraction':      'dust extraction',
    'bagfilter':           'bag filter',
    'pulsejet':            'pulse jet',
    'overheadconveyor':    'overhead conveyor',
    'floorconveyor':       'floor conveyor',
    'surfacetreatment':    'surface treatment',
    'spraywashing':        'spray washing',
    'diptype':             'dip type',
    'spraytype':           'spray type',
    'hotairoven':          'hot air oven',
    'hotairgenerator':     'hot air generator',
    'hagbox':              'hag box',
    'fumeextraction':      'fume extraction',
    'fumeextractor':       'fume extractor',
    'fumescrubber':        'fume scrubber',
    'wetscrubber':         'wet scrubber',
    'dryscrubber':         'dry scrubber',
    'pollutioncontrol':    'pollution control',
    'airsupply':           'air supply',
    'airsupplyunit':       'air supply unit',
    'airhandlingunit':     'air handling unit',
    'freshairsupply':      'fresh air supply',
    'materialhandling':    'material handling',
    'filterpress':         'filter press',
    'membranefilter':      'membrane filter',
    'electrichoist':       'electric hoist',
    'manualhoist':         'manual hoist',
    'chainhoist':          'chain hoist',
    'flameproofhoist':     'flame proof hoist',
    'overheadcrane':       'overhead crane',
    'jibcrane':            'jib crane',
    'gantrycrane':         'gantry crane',
    'heatexchanger':       'heat exchanger',
    'combustionchamber':   'combustion chamber',
    'activatedcarbon':     'activated carbon',
};

function normalizeCompounds(query) {
    if (!query) return query;
    let q = query.toLowerCase();
    for (const [compound, expansion] of Object.entries(COMPOUND_EXPANSIONS)) {
        const re = new RegExp(`\\b${compound.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'g');
        q = q.replace(re, expansion);
    }
    return q;
}

// Phrase modifiers — subtype/variant qualifiers that should be treated as
// adjacent phrases (not split into separate tokens). Detected by parser as
// a regex over the cleaned query; stored in intent.modifiers; used by the
// scorer to boost chunks where the full phrase appears.
const MODIFIER_PATTERNS = [
    // Paint booth subtypes
    { pattern: /\bdry\s+type\b/i,        phrase: 'dry type' },
    { pattern: /\bwet\s+type\b/i,        phrase: 'wet type' },
    { pattern: /\bside\s+draft\b/i,      phrase: 'side draft' },
    { pattern: /\bcross\s+draft\b/i,     phrase: 'cross draft' },
    { pattern: /\bdown\s+draft\b/i,      phrase: 'down draft' },
    { pattern: /\bside\s+draught\b/i,    phrase: 'side draught' },
    { pattern: /\bcross\s+draught\b/i,   phrase: 'cross draught' },
    { pattern: /\bdown\s+draught\b/i,    phrase: 'down draught' },
    { pattern: /\bwater\s+curtain\b/i,   phrase: 'water curtain' },
    { pattern: /\bwater\s+wall\b/i,      phrase: 'water wall' },
    { pattern: /\bwater\s+wash\b/i,      phrase: 'water wash' },
    { pattern: /\bwater\s+spray\b/i,     phrase: 'water spray' },
    { pattern: /\bwaterfall\b/i,         phrase: 'waterfall' },
    { pattern: /\bairless\s+spray\b/i,   phrase: 'airless spray' },
    { pattern: /\belectrostatic\b/i,     phrase: 'electrostatic' },
    { pattern: /\bconveyo(?:r|u)?ised\b/i, phrase: 'conveyorised' },
    { pattern: /\bbatch\s+type\b/i,      phrase: 'batch type' },
    // Materials
    { pattern: /\bstainless\s+steel\b/i, phrase: 'stainless steel' },
    { pattern: /\bcarbon\s+steel\b/i,    phrase: 'carbon steel' },
    { pattern: /\bmild\s+steel\b/i,      phrase: 'mild steel' },
    // Drive / motor types
    { pattern: /\bdirect\s+drive\b/i,    phrase: 'direct drive' },
    { pattern: /\bbelt\s+drive\b/i,      phrase: 'belt drive' },
    // Surface treatment
    { pattern: /\bpowder\s+coating\b/i,  phrase: 'powder coating' },
    { pattern: /\bhot\s+air\b/i,         phrase: 'hot air' },
];

module.exports = { PRODUCT_MAP, DOC_TYPES, COMPANY_LIST, EQUIPMENT_COMPANIONS,
                   COMPOUND_EXPANSIONS, MODIFIER_PATTERNS, normalizeCompounds };
