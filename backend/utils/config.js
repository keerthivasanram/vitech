'use strict';

const { getDb } = require('../db');

const DEFAULTS = {
    workspace_name:             'Vitech Intelligence',
    data_storage_path:          '',
    max_file_size:              '100',
    auto_process_toggle:        'false',
    allowed_file_types:         'PDF,DOCX,DOC,TXT,CSV,XLSX,XLS,PPTX,PPT,DWG,DXF,SLDPRT,SLDASM,SLDDRW,PRT,ASM,IPT,IAM,CATPART,CATPRODUCT,3DS,SAT,FBX,DAE,JPG,JPEG,PNG,STEP,STP,IGES,IGS,STL,OBJ',
    ai_temperature:             '0.1',
    ai_max_tokens:              '200',
    search_top_k:               '20',
    search_similarity_threshold:'0.0',
    chunk_size:                 '500',
    batch_size:                 '10',
    search_semantic_enabled:    'true',
    search_keyword_enabled:     'true',
    hybrid_toggle:              'true',
    security_data_retention:    '365',
};

let _cache = null;
let _cacheTime = 0;
const TTL = 60_000; // 60 seconds

async function getConfig() {
    if (_cache && Date.now() - _cacheTime < TTL) return _cache;
    try {
        const rows = await getDb().collection('system_settings').find({}).toArray();
        _cache = { ...DEFAULTS, ...Object.fromEntries(rows.map(r => [r.key, r.value])) };
        _cacheTime = Date.now();
    } catch {
        _cache = { ...DEFAULTS };
    }
    return _cache;
}

function invalidateConfig() {
    _cache = null;
}

module.exports = { getConfig, invalidateConfig };
