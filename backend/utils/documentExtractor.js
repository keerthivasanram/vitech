const pdf = require('pdf-parse');
const mammoth = require('mammoth');
const xlsx = require('xlsx');
const officeparser = require('officeparser');
const path = require('path');
const { createWorker } = require('tesseract.js');
const sharp = require('sharp');
const pdfjsLib = require('pdfjs-dist/legacy/build/pdf.js');

const withTimeout = (promise, ms, failureMessage) => {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error(failureMessage)), ms))
  ]);
};

/**
 * Extracts raw text from various document formats with a 15-second timeout ceiling to prevent queue freezes.
 * @param {Buffer} buffer - File buffer
 * @param {string} originalName - Original filename with extension
 * @param {string} mimetype - Optional MIME type
 * @returns {Promise<string>} - Extracted text
 */
const extractText = async (buffer, originalName, mimetype = '') => {
  const extension = path.extname(originalName).toLowerCase();
  let extractedText = '';
  const TIMEOUT_MS = 30000; // Increased to 30 seconds for OCR

  try {
    if (mimetype === 'application/pdf' || extension === '.pdf') {
      try {
          const data = await withTimeout(pdf(buffer), TIMEOUT_MS, 'PDF reading timeout exceeded');
          extractedText = data.text;
          
          // SCANNED PDF DETECTION: If text is nearly empty for a non-tiny file, attempt OCR
          if (extractedText.trim().length < 100 && buffer.length > 5000) {
              console.log(`[OCR_DETECT] Scanned PDF detected: "${originalName}". Running local OCR...`);
              const ocrText = await performOCR(buffer);
              if (ocrText && ocrText.length > 100) {
                  extractedText = ocrText;
                  console.log(`[OCR_SUCCESS] Extracted ${ocrText.length} characters via OCR from "${originalName}"`);
              }
          }
      } catch (e) {
          console.warn(`[PDF_PARSE_WARN] ${originalName}:`, e.message);
          extractedText = `Text extraction bypassed for PDF (Timeout or Corrupt): ${originalName}`;
      }
    } else if (mimetype === 'text/plain' || extension === '.txt') {
      extractedText = buffer.toString('utf-8');
    } else if (mimetype === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' || extension === '.docx' || extension === '.doc') {
      try {
          const result = await withTimeout(mammoth.extractRawText({ buffer }), TIMEOUT_MS, 'DOCX reading timeout exceeded');
          extractedText = result.value;
      } catch (e) {
          console.warn(`[DOCX_PARSE_WARN] ${originalName}:`, e.message);
          extractedText = `Document content could not be extracted (Timeout or Corrupt): ${originalName}`;
      }
    } else if (mimetype === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' || 
               mimetype === 'application/vnd.ms-excel' || 
               extension === '.xlsx' || 
               extension === '.xls') {
      try {
          // Wrap synchronous xlsx read in Promise to prevent event loop blocking, though read() is sync, we just wrap to be safe
          const extractExcel = new Promise((resolve) => {
             const workbook = xlsx.read(buffer, { type: 'buffer' });
             let excelText = '';
             workbook.SheetNames.forEach(sheetName => {
               excelText += xlsx.utils.sheet_to_csv(workbook.Sheets[sheetName]) + '\n';
             });
             resolve(excelText);
          });
          extractedText = await withTimeout(extractExcel, TIMEOUT_MS, 'EXCEL reading timeout exceeded');
      } catch (e) {
          console.warn(`[EXCEL_PARSE_WARN] ${originalName}:`, e.message);
          extractedText = `Data could not be extracted from Excel file (Timeout or Corrupt): ${originalName}`;
      }
    } else if (mimetype === 'text/csv' || extension === '.csv') {
      extractedText = buffer.toString('utf-8');
    } else if (mimetype === 'application/vnd.openxmlformats-officedocument.presentationml.presentation' || 
               mimetype === 'application/vnd.ms-powerpoint' || 
               extension === '.pptx' || 
               extension === '.ppt') {
      try {
        const ast = await withTimeout(officeparser.parseOffice(buffer), TIMEOUT_MS, 'PPT reading timeout exceeded');
        extractedText = typeof ast.toText === 'function' ? ast.toText() : ast.toString();
      } catch (err) {
        console.warn(`[OFFICE_PARSER_WARN] ${originalName}:`, err.message);
        // Fallback for .ppt if officeparser fails
        extractedText = `File content could not be extracted (Timeout or Corrupt): ${originalName}`;
      }
    } else {
      // Fallback: Just return the filename as metadata if type is unknown
      extractedText = `File metadata only (Unsupported content format): ${originalName}`;
    }

    return extractedText.replace(/\0/g, '');
  } catch (error) {
    console.error(`[EXTRACT_ERROR_FATAL] ${originalName}:`, error.message);
    return `Critical extraction failure: ${originalName}`; // Never throw to prevent 500 errors
  }
};

/**
 * Performs OCR on PDF pages by extracting embedded images and running Tesseract.
 * Uses a single shared worker across all images (worker init is ~2s overhead each).
 */
async function performOCR(buffer) {
    let worker = null;
    try {
        const data = new Uint8Array(buffer);
        const loadingTask = pdfjsLib.getDocument({
            data,
            disableFontFace: true,
            nativeImageDecoderSupport: 'none'
        });
        const doc = await loadingTask.promise;
        let fullText = '';
        let imageCount = 0;

        // Initialize one worker upfront — reused across every page/image to avoid
        // repeated multi-second init overhead.
        worker = await createWorker('eng');

        // Process first 10 pages maximum to prevent timeouts
        const maxPages = Math.min(doc.numPages, 10);

        for (let i = 1; i <= maxPages; i++) {
            const page = await doc.getPage(i);
            const ops = await page.getOperatorList();

            for (let j = 0; j < ops.fnArray.length; j++) {
                if (ops.fnArray[j] === pdfjsLib.OPS.paintImageXObject || ops.fnArray[j] === pdfjsLib.OPS.paintInlineImageXObject) {
                    const imgKey = ops.argsArray[j][0];
                    try {
                        const img = await page.objs.get(imgKey);
                        if (!img || !img.data) continue;

                        // Convert raw pixel data to PNG via Sharp
                        const imageBuffer = await sharp(img.data, {
                            raw: { width: img.width, height: img.height, channels: 3 }
                        }).png().toBuffer();

                        const { data: { text } } = await worker.recognize(imageBuffer);
                        if (text && text.trim()) {
                            fullText += text + '\n';
                            imageCount++;
                        }
                    } catch (imgErr) {
                        console.warn(`[OCR_IMAGE_ERR] Page ${i} img ${imgKey}:`, imgErr.message);
                    }
                }
            }
        }
        console.log(`[OCR_DONE] Processed ${imageCount} images across ${maxPages} pages → ${fullText.length} chars`);
        return fullText;
    } catch (err) {
        console.error('[OCR_FATAL_ERR]:', err.message);
        return '';
    } finally {
        if (worker) {
            try { await worker.terminate(); } catch {}
        }
    }
}

module.exports = {
  extractText
};
