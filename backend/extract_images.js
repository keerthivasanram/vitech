const fs = require('fs');
const path = require('path');
const pdfjsLib = require('pdfjs-dist/legacy/build/pdf.js');

const filePath = path.join(__dirname, 'uploads/1775441989753-162773226-bluebridferesume.pdf');

async function extractImages() {
    console.log(`Analyzing PDF for images: ${filePath}`);
    const data = new Uint8Array(fs.readFileSync(filePath));
    
    const loadingTask = pdfjsLib.getDocument({ data });
    const doc = await loadingTask.promise;
    
    console.log(`Total Pages: ${doc.numPages}`);
    
    for (let i = 1; i <= doc.numPages; i++) {
        const page = await doc.getPage(i);
        const ops = await page.getOperatorList();
        
        console.log(`Page ${i} operators: ${ops.fnArray.length}`);
        
        for (let j = 0; j < ops.fnArray.length; j++) {
            if (ops.fnArray[j] === pdfjsLib.OPS.paintImageXObject || ops.fnArray[j] === pdfjsLib.OPS.paintInlineImageXObject) {
                const imgKey = ops.argsArray[j][0];
                console.log(`Found image object: ${imgKey}`);
                
                try {
                    const img = await page.objs.get(imgKey);
                    console.log(`Image properties: Width=${img.width}, Height=${img.height}, BPC=${img.bitsPerComponent}`);
                    
                    // Note: This returns raw data. We might need to encode it to PNG/JPG.
                    // But Tesseract might accept the raw data if we provide metadata.
                    // Actually, let's just save one to test.
                    if (img.data) {
                        console.log(`Raw data size: ${img.data.length}`);
                    }
                } catch (e) {
                    console.warn('Could not load image object:', imgKey, e.message);
                }
            }
        }
    }
}

extractImages().catch(err => console.error('FAILED:', err));
