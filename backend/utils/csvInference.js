const fs = require('fs');
const path = require('path');
const xlsx = require('xlsx');

/**
 * Intelligent CSV Inference Module
 * Simulates an LLM-like response by extracting data from CSV results based on query relevance.
 */
const generateNeuralInsights = async (query, matchedDocuments) => {
    if (!query || query === '*') return null;
    
    // Find CSV/XLSX matches among results
    const dataDocs = matchedDocuments.filter(doc => {
        const ext = path.extname(doc.path).toLowerCase();
        return ext === '.csv' || ext === '.xlsx' || ext === '.xls';
    });

    if (dataDocs.length === 0) return null;

    try {
        const primaryDoc = dataDocs[0];
        const filePath = primaryDoc.path;

        if (!fs.existsSync(filePath)) return null;

        // Load the data
        const workbook = xlsx.readFileSync(filePath);
        const sheetName = workbook.SheetNames[0];
        const rows = xlsx.utils.sheet_to_json(workbook.Sheets[sheetName]);

        if (rows.length === 0) return null;

        // Search for relevant rows (Case-insensitive keyword match)
        const keywords = query.toLowerCase().split(' ').filter(k => k.length > 2);
        const relevantRows = rows.filter(row => {
            const rowStr = JSON.stringify(row).toLowerCase();
            return keywords.some(k => rowStr.includes(k));
        }).slice(0, 3); // Top 3 matches

        if (relevantRows.length === 0) {
            return `Neural audit for "${primaryDoc.name}" initialized. The system has identified this resource as a structured data set. Direct matches for search criteria were not pinpointed in the local node, but peripheral associations suggest relevance to ${primaryDoc.project || 'the current context'}.`;
        }

        // Simulating "LLM Summary"
        const summary = `NEURAL INSIGHT: Data analysis centered on "${primaryDoc.name}" reveals critical metrics. For your query "${query}", the intelligence core extracted the following parameters: 
        
${relevantRows.map((r, i) => `[Entry ${i+1}]: ${Object.entries(r).map(([k,v]) => `${k}=${v}`).join(', ')}`).join('\n')}

Synthesis suggests these values are representative of ${primaryDoc.client || 'target'} operations within ${primaryDoc.project || 'system'} parameters. 
        Metadata Tags: [QN: ${primaryDoc.qn || 'N/A'}, Dept: ${primaryDoc.department || 'N/A'}, Author: ${primaryDoc.author || 'N/A'}, Type: ${primaryDoc.doc_type || 'N/A'}]`;

        return summary;
    } catch (error) {
        console.error('[CSV_INFERENCE_ERROR]:', error);
        return null;
    }
};

module.exports = { generateNeuralInsights };
