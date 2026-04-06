const { createWorker } = require('tesseract.js');
const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, 'uploads/1775441989753-162773226-bluebridferesume.pdf');

async function testOcrDirect() {
    console.log('Testing OCR directly on PDF buffer...');
    const buffer = fs.readFileSync(filePath);
    
    const worker = await createWorker('eng');
    try {
        // Tesseract.js v5+ sometimes supports PDF in browser, let's see in Node
        const { data: { text } } = await worker.recognize(buffer);
        console.log('--- OCR RESULTS ---');
        console.log(`Length: ${text.length}`);
        console.log(`Preview: ${text.substring(0, 500)}`);
    } catch (err) {
        console.error('Direct PDF OCR failed:', err.message);
    } finally {
        await worker.terminate();
    }
}

testOcrDirect();
