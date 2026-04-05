const express = require('express');
const router = express.Router();
const { parseQueryIntent } = require('../utils/queryParser');
const SearchOrchestrator = require('../services/search/SearchOrchestrator');

/**
 * POST /api/semantic-search
 * Hybrid modular search pipeline.
 */
router.post('/', async (req, res) => {
  const {
    query,
    companyType,
    project,
    fileType
  } = req.body;

  if (!query) return res.status(400).json({ success: false, error: 'Search query is required' });

  try {
    const trimmedQuery = (query || '').trim();
    
    // Auto-detect intent from query string
    const intent = parseQueryIntent(trimmedQuery);

    console.log(`[SEARCH] Query: "${trimmedQuery}", Filters: { companyType: "${companyType}", project: "${project}", fileType: "${fileType}" }`);

    // Delegate execution to the Modular Architecture
    const result = await SearchOrchestrator.executeSearch(req.body, intent);

    res.json(result);
  } catch (err) {
    console.error('[MONGO_SEARCH_ERROR]:', err);
    res.status(500).json({ error: 'Search failed', details: err.message });
  }
});

module.exports = router;
