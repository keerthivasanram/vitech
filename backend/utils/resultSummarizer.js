'use strict';

const axios = require('axios');

async function summarizeResults(query, results) {
    if (!results || results.length === 0) return null;

    try {
        const OLLAMA_URL = process.env.OLLAMA_URL || 'http://localhost:11434';
        const OLLAMA_MODEL = process.env.OLLAMA_MODEL || 'vitech-ai';

        const context = results.slice(0, 5).map((r, i) => {
            const snippet = (r.extractedText || r.chunk_text || '').slice(0, 300).replace(/\s+/g, ' ');
            return `[${i + 1}] ${r.name || 'Unknown'} (Client: ${r.client || 'N/A'})${snippet ? ': ' + snippet : ''}`;
        }).join('\n');

        const prompt = `User searched for: "${query}"\n\nTop matching documents:\n${context}\n\nWrite a concise 2-3 sentence summary of what was found. Mention key document names and relevant details. Be professional and direct.`;

        const res = await axios.post(`${OLLAMA_URL}/api/generate`, {
            model: OLLAMA_MODEL,
            prompt,
            stream: false,
            options: { temperature: 0.2, num_predict: 150 }
        }, { timeout: 10000 });

        const text = res.data.response && res.data.response.trim();
        return text || null;
    } catch {
        return null;
    }
}

module.exports = { summarizeResults };
