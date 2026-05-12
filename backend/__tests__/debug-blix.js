'use strict';
require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const { initDb, getDb } = require('../db');
const { parseQueryIntent } = require('../utils/queryParser');

const STOP = new Set(['what','how','where','when','who','why','are','the','is','and','for','with','about','can','you','tell','me','details','info','information','show','find','search','get','give','have','all','any','this','that','documents','files','related','to','of','in','on','at','by']);

async function run() {
    await initDb();
    const db = getDb();
    const q = 'BLIX paint booth';
    const intent = parseQueryIntent(q);
    const queryWords = q.split(/\s+/).filter(w => w && !STOP.has(w.toLowerCase()));

    const chunks = await db.collection('chunks').find({ $text: { $search: 'BLIX paint booth' } })
        .sort({ score: { $meta: 'textScore' } }).limit(20).toArray();

    console.log('Pool size:', chunks.length);

    let andFail = 0, scoreFail = 0, pass = 0;
    const textWords = queryWords.filter(w => w.length > 1 && !/^\d/.test(w));

    for (const doc of chunks) {
        const hay = ((doc.search_blob||'') + ' ' + (doc.file_name||'') + ' ' + (doc.chunk_text||'')).toLowerCase();
        const passAnd = textWords.every(w => hay.includes(w.toLowerCase()));
        if (!passAnd) { andFail++; continue; }

        // Simplified score calc
        const blob = (doc.search_blob||'').toLowerCase();
        let matchCount = 0;
        (intent.productKeywords||[]).forEach(kw => { if (blob.includes(kw.toLowerCase())) matchCount++; });
        const totalKeywords = intent.productKeywords?.length || 0;
        const keywordCoverage = totalKeywords > 0 ? matchCount/totalKeywords : 0;

        let kw_s = 0;
        if (intent.product && doc.metadata?.product === intent.product) kw_s += 2.0;
        if (totalKeywords > 0) { kw_s += keywordCoverage * 1.5; if (matchCount === totalKeywords) kw_s += 2.5; }

        const rawHay = ((doc.search_blob||'') + ' ' + (doc.chunk_text||'')).toLowerCase();
        let totalFreq = 0;
        for (const qw of queryWords) {
            const safe = qw.toLowerCase().replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&');
            totalFreq += (rawHay.match(new RegExp(safe, 'g')) || []).length;
        }
        const text_s = Math.min((totalFreq / queryWords.length) / 5.0, 1.0) * 4.0;

        const fn = (doc.file_name||'').toLowerCase().replace(/\.[^.]+$/, '');
        const inName = queryWords.filter(w => fn.includes(w.toLowerCase()));
        const fn_s = inName.length === queryWords.length ? 8 : inName.length > 0 ? inName.length * 2 : 0;

        let rawScore = (kw_s + text_s + fn_s);
        const kwConf = totalKeywords > 0 ? matchCount / totalKeywords : 1.0;
        const textConf = queryWords.length > 0 ? Math.max(Math.min(text_s / 8.0, 1.0), 0.3) : 1.0;
        rawScore *= Math.sqrt(kwConf * textConf);
        const expectedMax = 20 + Math.min(queryWords.length * 2, 10);
        const finalScore = Math.min(rawScore / expectedMax, 1.0) * 100;

        if (finalScore <= 0.1) { scoreFail++; }
        else { pass++; }

        console.log(doc.file_name.slice(0,40).padEnd(42), '| kw:', kw_s.toFixed(1), 'txt:', text_s.toFixed(1), 'fn:', fn_s, '| final:', finalScore.toFixed(1) + '%');
    }
    console.log('\nAND filtered:', andFail, '| score<=0.1:', scoreFail, '| pass:', pass);
    process.exit(0);
}
run().catch(e => { console.error(e); process.exit(1); });
