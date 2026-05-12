'use strict';

const PYTHON_SEARCH_URL = process.env.PYTHON_SEARCH_URL || 'http://localhost:8000/search';

const SEARCH_STOP_WORDS = new Set([
    'what','how','where','when','who','why','are','the','is','and','for',
    'with','about','can','you','tell','me','details','info','information',
    'show','find','search','get','give','have','all','any','this','that',
    'documents','files','related','to','of','in','on','at','by'
]);

function buildFileTypeRegex(fileType) {
    if (!fileType) return null;
    const exts = [];
    for (const t of fileType.split(',').map(s => s.trim()).filter(Boolean)) {
        if (t === 'cad')         exts.push('dwg','dxf','sldprt','sldasm','slddrw','prt','asm','ipt','iam','catpart','catproduct','3ds','sat','fbx','dae','step','stp','iges','igs','stl','obj');
        else if (t === 'images') exts.push('jpg','jpeg','png','gif','bmp','webp','tiff','tif','svg');
        else if (t === 'docx')   exts.push('doc','docx');
        else if (t === 'xlsx')   exts.push('xls','xlsx');
        else exts.push(t.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&'));
    }
    return new RegExp(`\\.(${exts.join('|')})$`, 'i');
}

// Monotonic axis precision scorer. Both qVal and dbVal must be in meters.
// Returns [0,1]: 1.0 = exact, 0.0 = outside 35% tolerance.
function compareAxis(qVal, dbVal) {
    if (qVal === null || qVal === undefined) return 0.5;
    if (dbVal === null || dbVal === undefined) return 0.0;
    const pctDiff = Math.abs(dbVal - qVal) / qVal;
    if (pctDiff < 0.02) return 1.00;
    if (pctDiff < 0.05) return 0.90;
    if (pctDiff < 0.10) return 0.75;
    if (pctDiff < 0.20) return 0.50;
    if (pctDiff < 0.35) return 0.20;
    return 0.0;
}

module.exports = { PYTHON_SEARCH_URL, SEARCH_STOP_WORDS, buildFileTypeRegex, compareAxis };
