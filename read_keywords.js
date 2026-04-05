const { extractText } = require('./backend/utils/documentExtractor');
const fs = require('fs');
const path = require('path');

const filePath = path.join('d:', 'user1', 'Desktop', 'searchengine', 'backend', 'uploads', '1774895062333-532395072-KEY WORDS.docx');

async function run() {
    try {
        const buffer = fs.readFileSync(filePath);
        const text = await extractText(buffer, 'KEY WORDS.docx');
        console.log('--- EXTRACTED KEYWORDS DATA ---');
        console.log(text);
        console.log('--- END DATA ---');
    } catch (e) {
        console.error('Error:', e);
    }
}
run();
