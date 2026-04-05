const pdf = require('pdf-parse');
const mammoth = require('mammoth');
const xlsx = require('xlsx');
const officeparser = require('officeparser');
const path = require('path');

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
  const TIMEOUT_MS = 15000; // 15 seconds ceiling

  try {
    if (mimetype === 'application/pdf' || extension === '.pdf') {
      try {
          const data = await withTimeout(pdf(buffer), TIMEOUT_MS, 'PDF reading timeout exceeded');
          extractedText = data.text;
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

module.exports = {
  extractText
};
