const sharp = require('sharp');
console.log('Sharp loaded.');
const { createWorker } = require('tesseract.js');
console.log('Tesseract loaded.');

async function test() {
    console.log('Starting test...');
    const worker = await createWorker('eng');
    console.log('Worker created.');
    await worker.terminate();
    console.log('Worker terminated. ALL GOOD.');
}

test().catch(err => console.error('TEST FAILED:', err));
