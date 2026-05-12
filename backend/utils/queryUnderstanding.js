'use strict';

const axios = require('axios');

const INTENT_PROMPT = `You are a query parser for an industrial document search engine.
Extract a structured intent from the user query. Return ONLY valid JSON with no extra text.
Schema:
{
  "keywords": ["search terms"],
  "client": "company name or null",
  "fileType": "PDF|DOCX|DWG|etc or null",
  "dateAfter": "YYYY or null",
  "dateBefore": "YYYY or null",
  "dimensions": { "length_mm": null, "width_mm": null, "height_mm": null },
  "category": "product category or null",
  "intent": "search"
}
Examples:
"paint booth drawings from ABC" -> {"keywords":["paint booth"],"client":"ABC","fileType":"DWG","dimensions":{"length_mm":null,"width_mm":null,"height_mm":null},"category":"paint booth","intent":"search","dateAfter":null,"dateBefore":null}
"50mm bolts after 2020" -> {"keywords":["bolts"],"client":null,"fileType":null,"dimensions":{"length_mm":50,"width_mm":null,"height_mm":null},"category":null,"intent":"search","dateAfter":"2020","dateBefore":null}`;

async function extractIntent(query) {
    try {
        const OLLAMA_URL = process.env.OLLAMA_URL || 'http://localhost:11434';
        const OLLAMA_MODEL = process.env.OLLAMA_MODEL || 'vitech-ai';

        const res = await axios.post(`${OLLAMA_URL}/api/generate`, {
            model: OLLAMA_MODEL,
            prompt: `${INTENT_PROMPT}\n\nQuery: "${query}"\nJSON:`,
            stream: false,
            options: { temperature: 0, num_predict: 300 }
        }, { timeout: 500 });

        const match = res.data.response && res.data.response.match(/\{[\s\S]*\}/);
        if (!match) return null;
        const parsed = JSON.parse(match[0]);
        // Must have at least keywords array to be useful
        if (!Array.isArray(parsed.keywords)) return null;
        return parsed;
    } catch {
        return null;
    }
}

module.exports = { extractIntent };
