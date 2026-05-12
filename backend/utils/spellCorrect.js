'use strict';
const { PRODUCT_MAP, DOC_TYPES, COMPANY_LIST } = require('./keywordConfig');

// Common industrial/technical words not already covered by keywordConfig
const EXTRA_VOCAB = [
    // Document / offer types
    'techno', 'commercial', 'technical', 'specification', 'industrial',
    'quotation', 'offer', 'datasheet', 'certificate', 'report',
    'manual', 'standard', 'catalog', 'catalogue', 'schedule',
    'drawing', 'layout', 'general', 'arrangement', 'proposal',
    // Equipment categories
    'blower', 'motor', 'pump', 'valve', 'filter', 'separator',
    'conveyor', 'overhead', 'trolley', 'crane', 'hoist', 'gantry',
    'scrubber', 'pretreatment', 'gratings', 'grating',
    // Paint booth
    'painting', 'booth', 'paint', 'spray', 'airless', 'curtain', 'baffle',
    'draught', 'draft', 'enclosure',
    // Powder coating
    'powder', 'coating', 'curing', 'recovery', 'electrostatic',
    // Oven / heating
    'oven', 'baking', 'drying', 'heating', 'combustion', 'burner',
    'lpg', 'conveyorised', 'camel',
    // Pretreatment components
    'degreasing', 'phosphating', 'surface', 'washing', 'skimmer',
    'agitation', 'transporter', 'passivation', 'chromating',
    // Mechanical / fluid
    'hydraulic', 'pneumatic', 'electrical', 'mechanical', 'automation',
    'extraction', 'collector', 'generator', 'separator', 'cyclone',
    // General industrial
    'installation', 'maintenance', 'operation', 'performance',
    'capacity', 'efficiency', 'pressure', 'temperature', 'velocity',
    'exhaust', 'ventilation', 'assembly', 'handling', 'material',
    'heat', 'cooling', 'exchanger', 'chamber', 'fume', 'suction',
    'duct', 'ducts', 'ducting', 'ductwork',
    'pipe', 'pipes', 'piping', 'tank', 'tanks',
    'coil', 'coils', 'damper', 'dampers', 'diffuser',
    // Conveyor / material handling
    'monorail', 'trolley', 'floor', 'enclosed', 'jig', 'fixture',
    // Filter press
    'sludge', 'dewatering', 'membrane', 'press',
    // Hoist / crane
    'flameproof', 'explosion', 'atex', 'wire', 'chain', 'rope'
];

// Common English words that must NEVER be corrected — they are valid words
// even though they are not in the domain vocabulary.
// This prevents "duct"→"dust", "bolt"→"bowl", "beam"→"beat", etc.
const PROTECTED_ENGLISH = new Set([
    // Structural / mechanical
    'duct','duct','ducts','ducting','ductwork',
    'bolt','bolts','beam','beams','bracket','brackets',
    'plate','plates','sheet','sheets','frame','frames',
    'seal','seals','gasket','gaskets','bushing','bushings',
    'shaft','shafts','gear','gears','rack','racks',
    'belt','belts','band','bands','ring','rings',
    'rod','rods','bar','bars','tube','tubes',
    'nozzle','nozzles','hood','hoods','stack','stacks',
    'vent','vents','flap','flaps','cap','caps',
    'tray','trays','shelf','shelves','rack','racks',
    'drum','drums','barrel','barrels','bin','bins',
    'silo','silos','hopper','hoppers','chute','chutes',
    'grid','grids','mesh','screen','screens',
    // Fluid / flow
    'flow','flux','pipe','pipes','tube','tubes',
    'hose','hoses','line','lines','manifold',
    'tank','tanks','sump','basin','pit','trough',
    'inlet','outlet','port','ports','orifice',
    'nozzle','spray','jet','stream','drip',
    'leak','drain','drain','overflow','vent',
    // Electrical
    'wire','wires','cable','cables','lead','leads',
    'relay','relays','fuse','fuses','switch','switches',
    'panel','panels','board','boards','box','boxes',
    'load','loads','circuit','breaker','breakers',
    'volt','volts','amp','amps','watt','watts',
    'phase','hertz','frequency','current',
    // General technical
    'speed','rpm','ratio','torque','force','load',
    'mass','weight','density','volume','area',
    'rate','flow','level','height','width','depth',
    'length','size','gauge','scale','range','limit',
    'angle','degree','pitch','span','gap','space',
    'slot','hole','bore','notch','groove',
    // Common query words
    'find','show','give','list','with','have','need',
    'type','kind','sort','model','make','brand','name',
    'part','item','unit','set','kit','pack','batch',
    'new','used','old','next','last','same','type',
    'open','closed','fixed','free','auto','manual',
    'high','low','full','half','double','single',
    'side','top','bottom','front','back','left','right',
    'inner','outer','upper','lower','base','main',
    'long','short','wide','tall','small','large',
    'fast','slow','light','heavy','thin','thick',
    'hard','soft','hot','cold','warm','cool',
    'clean','dirty','clear','solid','hollow',
    // Measurement / units
    'meter','metre','meters','metres',
    'millimeter','millimetre','millimeters','millimetres',
    'centimeter','centimetre','centimeters','centimetres',
    'liter','litre','liters','litres',
    'kilogram','kilograms','gram','grams',
    'second','seconds','minute','minutes','hour','hours',
    'cubic','square','linear','total','gross','net',
    // Common English words likely in technical descriptions
    'system','systems','device','devices','tool','tools',
    'part','parts','section','sections','area','areas',
    'point','points','side','sides','end','ends',
    'line','lines','zone','zones','stage','stages',
    'cycle','cycles','step','steps','mode','modes',
    'plan','plans','test','tests','check','checks',
    'data','info','note','notes','code','codes',
    'term','terms','item','items','list','lists',
    'cost','rate','time','date','year','month','week',
    'work','task','job','role','use','user','users',
    'file','files','form','forms','case','cases',
    'type','types','class','level','levels','group','groups',
    'axis','axes','base','bases','core','cores',
    'edge','edges','face','faces','body','bodies',
    'head','heads','tail','tails','foot','feet',
    'wall','walls','roof','floor','door','gate',
    'port','path','lead','node','link','slot',
    'bank','bulk','burn','cast','coat','cool',
    'cure','cut','draw','drop','drum','fill',
    'feed','fold','form','fuse','glow','heat',
    'hold','hook','jack','join','keep','key',
    'kick','kill','knob','lift','lock','loop',
    'mark','mill','mix','mold','move','open',
    'pack','pass','pick','plug','pull','push',
    'roll','run','sand','save','seal','seat',
    'send','set','shut','slip','snap','soak',
    'sort','spin','stop','strip','turn','weld',
    'wrap','zero',
]);

function buildVocab() {
    const vocab = new Set(EXTRA_VOCAB);
    for (const [key, syns] of Object.entries(PRODUCT_MAP)) {
        key.toLowerCase().split(/\s+/).forEach(w => w.length >= 3 && vocab.add(w));
        syns.forEach(s => s.toLowerCase().split(/\s+/).forEach(w => w.length >= 3 && vocab.add(w)));
    }
    for (const [key, syns] of Object.entries(DOC_TYPES)) {
        key.toLowerCase().split(/\s+/).forEach(w => w.length >= 3 && vocab.add(w));
        syns.forEach(s => s.toLowerCase().split(/\s+/).forEach(w => w.length >= 3 && vocab.add(w)));
    }
    COMPANY_LIST.forEach(c => c.toLowerCase().split(/\s+/).forEach(w => w.length >= 3 && vocab.add(w)));
    return vocab;
}

// Damerau-Levenshtein distance: counts adjacent transpositions (e.g. "piant"→"paint") as 1 edit.
// This fixes "piant booth" → "paint booth" (instead of "plant booth" from plain Levenshtein).
function damerauLevenshtein(a, b) {
    if (a === b) return 0;
    if (!a.length) return b.length;
    if (!b.length) return a.length;
    const m = a.length, n = b.length;
    const d = Array.from({ length: m + 1 }, (_, i) => Array.from({ length: n + 1 }, (_, j) => i === 0 ? j : j === 0 ? i : 0));
    for (let i = 1; i <= m; i++) {
        for (let j = 1; j <= n; j++) {
            const cost = a[i - 1] === b[j - 1] ? 0 : 1;
            d[i][j] = Math.min(
                d[i - 1][j] + 1,        // deletion
                d[i][j - 1] + 1,        // insertion
                d[i - 1][j - 1] + cost  // substitution
            );
            if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
                d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + cost); // transposition
            }
        }
    }
    return d[m][n];
}

const VOCAB = buildVocab();
const VOCAB_ARRAY = Array.from(VOCAB);

// Max allowed edit distance based on word length
function maxDist(len) {
    if (len <= 3) return 0; // never correct very short words
    if (len <= 5) return 1; // allow 1 edit for 4-5 char words
    return 2;               // allow 2 edits for 6+ char words
}

function correctWord(word) {
    if (!word) return word;
    const lower = word.toLowerCase();
    if (/\d/.test(lower)) return word;           // preserve codes/measurements
    if (lower.length < 4)  return word;           // preserve short words (L/W/H/X etc.)
    if (VOCAB.has(lower))  return lower;          // already a known domain word
    if (PROTECTED_ENGLISH.has(lower)) return lower; // valid English word — never change it

    const allowed = maxDist(lower.length);
    if (allowed === 0) return lower;

    let bestMatch = null;
    let bestDist  = allowed + 1;

    for (const v of VOCAB_ARRAY) {
        if (Math.abs(v.length - lower.length) > allowed) continue;
        const dist = damerauLevenshtein(lower, v);
        if (dist < bestDist) {
            bestDist  = dist;
            bestMatch = v;
            if (dist === 1 && lower.length <= 5) break; // good enough for short words
        }
    }

    return bestMatch || lower;
}

/**
 * Corrects a full query string word-by-word against the domain vocabulary.
 * @param {string} query
 * @returns {{ corrected: string, original: string, changed: boolean }}
 */
function correctQuery(query) {
    if (!query || !query.trim()) return { corrected: query, original: query, changed: false };
    const words = query.trim().split(/\s+/);
    const correctedWords = words.map(w => {
        // Preserve negative-keyword prefix "-foo" so downstream parser still sees the exclusion
        if (w.startsWith('-') && w.length > 1) {
            return '-' + correctWord(w.slice(1));
        }
        return correctWord(w);
    });
    const corrected = correctedWords.join(' ');
    const changed = corrected !== query.trim();
    return { corrected, original: query.trim(), changed };
}

module.exports = { correctQuery };
