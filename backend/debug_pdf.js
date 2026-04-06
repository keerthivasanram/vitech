const fs = require('fs');
const path = require('path');
const pdf = require('pdf-parse');
require('dotenv').config();

const filePath = path.join(__dirname, 'uploads/1775441989753-162773226-bluebridferesume.pdf');

async function debugExtraction() {
    console.log(`Starting debug extraction for: ${filePath}`);
    
    if (!fs.existsSync(filePath)) {
        console.error('File not found!');
        return;
    }

    const buffer = fs.readFileSync(filePath);
    console.log(`File size: ${buffer.length} bytes`);

    try {
        console.log('Running pdf-parse...');
        const data = await pdf(buffer);
        
        console.log(`--- PDF METADATA ---`);
        console.log(`Pages: ${data.numpages}`);
        console.log(`Info:`, data.info);
        console.log(`Metadata:`, data.metadata);
        console.log(`Version: ${data.version}`);
        
        console.log(`--- EXTRACTED TEXT ---`);
        console.log(`Length: ${data.text.length} characters`);
        console.log(`Cleaned Length: ${data.text.trim().length} characters`);
        console.log(`Content: [[${data.text.substring(0, 500)}]]`);
        
        if (data.text.trim().length === 0) {
            console.log('\n[WARNING] NO TEXT EXTRACTED. This PDF is likely a scanned image or has restricted permissions.');
        }

    } catch (err) {
        console.error('Error during pdf-parse:', err);
    }
}

debugExtraction();
