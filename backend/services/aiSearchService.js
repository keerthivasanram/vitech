const axios = require('axios');
const { getDb } = require('../db');

const ROUTER_API_URL = process.env.ROUTER_API_URL || 'http://localhost:8000/chat-router';

/**
 * Orchestrates Natural Language to DB query execution.
 */
const performAiSearch = async (text) => {
  try {
    console.log(`[AI_SEARCH] Routing query: "${text}"`);
    
    // 1. Get structured intent from Python Router
    const routerRes = await axios.post(ROUTER_API_URL, { text }, {
      headers: { 'Authorization': `Bearer ${process.env.PYTHON_API_KEY || 'vitech-dev-secret'}` }
    });
    if (!routerRes.data || !routerRes.data.success) {
      throw new Error('Failed to route query via AI');
    }

    const { vector_query, filters } = routerRes.data.intent;
    console.log(`[AI_SEARCH] Intent detected:`, { vector_query, filters });

    const db = getDb();
    let mongoQuery = {};

    // 2. Build MongoDB Query
    if (vector_query) {
      // Use text search as a baseline (until full Vector search is wired to MongoDB)
      mongoQuery.$text = { $search: vector_query };
    }

    // 3. Apply Metadata Filters
    if (filters) {
      const escapeRegex = (string) => (string || '').replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&');
      if (filters.client) mongoQuery.client = { $regex: new RegExp(escapeRegex(filters.client), 'i') };
      if (filters.project) mongoQuery.project = { $regex: new RegExp(escapeRegex(filters.project), 'i') };
      if (filters.machine_category) mongoQuery.machine_category = filters.machine_category;
      if (filters.power_hp) mongoQuery.power_hp = Number(filters.power_hp);
      if (filters.technical_model) mongoQuery.technical_model = { $regex: new RegExp(escapeRegex(filters.technical_model), 'i') };
      
      // Dimension filters (if present)
      if (filters.dimension_filters) {
          const df = filters.dimension_filters;
          if (df.length_mm) mongoQuery.length_mm = df.length_mm;
          if (df.width_mm) mongoQuery.width_mm = df.width_mm;
          if (df.height_mm) mongoQuery.height_mm = df.height_mm;
      }
    }

    console.log(`[AI_SEARCH] Executing Mongo Query:`, JSON.stringify(mongoQuery));

    // 4. Execute Search
    const results = await db.collection('documents')
      .find(mongoQuery)
      .limit(20)
      .toArray();

    return {
      success: true,
      intent: { vector_query, filters },
      results
    };

  } catch (err) {
    console.error(`[AI_SEARCH_ERROR] ${err.message}`);
    throw err;
  }
};

module.exports = { performAiSearch };
