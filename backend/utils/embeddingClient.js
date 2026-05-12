const axios = require('axios');
require('dotenv').config({ override: false });

const EMBEDDING_API_URL = process.env.EMBEDDING_API_URL || 'http://localhost:8000/embed';

const getHeaders = () => ({
  'Authorization': `Bearer ${process.env.PYTHON_API_KEY || 'vitech-dev-secret'}`,
  'Content-Type': 'application/json'
});

/**
 * Communicates with the local doc-embedding-system (Python).
 * If file_name is provided, it triggers storage in Qdrant too.
 */
const getEmbedding = async (text, file_name = 'unknown_doc', chunk_index = 0) => {
  try {
    const response = await axios.post(EMBEDDING_API_URL, { 
      text, 
      file_name,
      chunk_index
    }, { headers: getHeaders() });
    
    if (response.data && response.data.embedding) {
      return response.data.embedding; // Format: number[]
    }
    
    console.error('[EMBEDDING_ERROR] Unexpected response:', response.data);
    throw new Error('Invalid response format from Embedding API');
  } catch (err) {
    console.error(`[EMBEDDING_ERROR] API call failed: ${err.message}`);
    // Fallback to zeros for resilience during development (Standard: 1536)
    return Array(384).fill(0.001); 
  }
};

const BULK_EMBEDDING_API_URL = EMBEDDING_API_URL.replace('/embed', '/embed-bulk');
const TABLE_EXTRACT_API_URL  = EMBEDDING_API_URL.replace('/embed', '/extract-tables');

/**
 * Communicates with the local doc-embedding-system (Python) for a batch of text.
 */
const getBulkEmbeddings = async (texts, file_name = 'unknown_doc', start_index = 0) => {
  let attempt = 0;
  const maxRetries = 3;

  while (attempt < maxRetries) {
    try {
      const response = await axios.post(BULK_EMBEDDING_API_URL, { 
        texts, 
        file_name,
        start_index
      }, { 
        headers: getHeaders(),
        timeout: 120000 
      }); // Increased to 120s for bulk stabilization
      
      if (response.data && response.data.success) {
        return true; 
      }
      
      console.warn(`[EMBEDDING_BULK_WARN] Attempt ${attempt+1} failed:`, response.data);
    } catch (err) {
      const errorDetail = err.response ? JSON.stringify(err.response.data) : (err.code || err.message);
      console.warn(`[EMBEDDING_BULK_ERROR] Attempt ${attempt+1} call failed: ${errorDetail}`);
    }
    attempt++;
    if (attempt < maxRetries) {
      // Small cooldown to prevent socket exhaustion and give the Python server a break
      await new Promise(r => setTimeout(r, 500)); 
    }
  }
  
  throw new Error(`Failed to process bulk embeddings for ${file_name} after ${maxRetries} attempts`);
};

const extractTables = async (filePath) => {
    try {
        const response = await axios.post(TABLE_EXTRACT_API_URL, {
            file_path: filePath
        }, { headers: getHeaders(), timeout: 60000 });

        const { success, rows, error } = response.data;
        if (!success || !rows || rows.length === 0) {
            if (error) console.warn(`[TABLE_EXTRACT_WARN] ${filePath}: ${error}`);
            return [];
        }
        console.log(`[TABLE_EXTRACT] ${filePath}: ${rows.length} structured rows extracted`);
        return rows;
    } catch (err) {
        console.warn(`[TABLE_EXTRACT_ERROR] ${filePath}: ${err.message} — skipping`);
        return [];
    }
};

module.exports = {
  getEmbedding,
  getBulkEmbeddings,
  extractTables
};
