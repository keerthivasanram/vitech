const { scanFolder } = require('../services/folderScanner');
const { initDb } = require('../db');
const path = require('path');

async function testScan() {
    try {
        await initDb();
        const folderPath = 'D:/user1/Desktop/searchengine/frontend/src/assets';
        console.log(`Scanning: ${folderPath}`);
        const result = await scanFolder(folderPath);
        console.log('Result:', result);
    } catch (err) {
        console.error('Scan Error:', err);
    } finally {
        process.exit();
    }
}

testScan();
