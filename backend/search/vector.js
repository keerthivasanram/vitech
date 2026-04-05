const axios = require('axios');
require('dotenv').config({ override: false });

const EMBEDDING_API_URL = process.env.EMBEDDING_API_URL || 'http://localhost:8000/embed';
const SEARCH_API_URL = EMBEDDING_API_URL.replace('/embed', '/search');

/**
 * Calls the local Python Embedding API to execute vector similarity search
 * and mapped the returned Qdrant scores efficiently into a JavaScript Map.
 * 
 * @param {string} query The raw user query
 * @param {number} topK Limit of vector results to fetch
 * @returns {Promise<Map<string, number>>} Map mapping file_name or file_id to scalar vector_score
 */
async function getVectorScores(query, topK = 200) {
    const vectorMap = new Map();
    if (!query) return vectorMap; // Empty map on blank query

    try {
        const response = await axios.get(`${SEARCH_API_URL}?q=${encodeURIComponent(query)}&limit=${topK}`, {
            headers: { 'Authorization': `Bearer ${process.env.PYTHON_API_KEY || 'vitech-dev-secret'}` },
            timeout: 2500 // Fail fast so we don't break the 100ms budget if Python stalls
        });

        if (response.data && response.data.results) {
            response.data.results.forEach(hit => {
                // The python service returns 'file' or 'file_id' or 'id'
                const docId = hit.file_id || hit.file;
                if (docId) {
                    // It's possible Python returns multiple chunks from the same file.
                    // We only store the highest score for any given file.
                    const existingScore = vectorMap.get(docId) || 0;
                    if (hit.score > existingScore) {
                        vectorMap.set(docId, hit.score);
                    }
                }
            });
        }
    } catch (err) {
        console.warn(`[VECTOR_WARN] Vector engine unreachable or timed out: ${err.message}. Proceeding with pure keyword matrix.`);
        // Note: We silently swallow the error to guarantee search uptime under keyword constraints
    }

    return vectorMap;
}

module.exports = { getVectorScores };
