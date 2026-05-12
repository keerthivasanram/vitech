const express = require('express');
const router = express.Router();
const { z } = require('zod');
const validate = require('../middleware/validate');
const { parseQueryIntent } = require('../utils/queryParser');
const { extractIntent } = require('../utils/queryUnderstanding');
const { correctQuery } = require('../utils/spellCorrect');
const SearchOrchestrator = require('../services/search/SearchOrchestrator');
const { normalizeCompounds } = require('../utils/keywordConfig');

const searchSchema = z.object({
  query: z.string().max(500).optional().default(''),
  year: z.string().optional(),
  noSpellCorrect: z.boolean().optional().default(false)
});

/**
 * POST /api/semantic-search
 * Hybrid modular search pipeline with spell correction.
 */
router.post('/', validate(searchSchema), async (req, res) => {
  const { query, client, companyType, project, fileType, noSpellCorrect } = req.body;

  try {
    const trimmedQuery = (query || '').trim();

    // Spell correction — normalises typos before intent extraction and DB query
    let spellCorrection = null;
    let effectiveQuery = trimmedQuery;
    if (!noSpellCorrect && trimmedQuery && trimmedQuery !== '*') {
      const sr = correctQuery(trimmedQuery);
      if (sr.changed) {
        spellCorrection = sr;
        effectiveQuery = sr.corrected;
        console.log(`[SPELL_CORRECT] "${trimmedQuery}" → "${effectiveQuery}"`);
      }
    }

    // Compound normalization: "paintbooth" → "paint booth", "dustcollector" → "dust collector"
    // Runs AFTER spell correction and BEFORE parseQueryIntent so PRODUCT_MAP regex matches.
    effectiveQuery = normalizeCompounds(effectiveQuery);

    // Rule-based parser always runs — it provides the structural fields that SearchOrchestrator
    // requires: isDimensionSearch, isDimensionOnly, dimensions.L/W/H, productKeywords, sizeHints, etc.
    const intent = parseQueryIntent(effectiveQuery);

    // LLM enrichment (Ollama) — supplements rule-based intent when online.
    // Only fields the rule parser DIDN'T detect are overridden to avoid format mismatch.
    if (effectiveQuery && effectiveQuery !== '*') {
      const llmIntent = await extractIntent(effectiveQuery);
      if (llmIntent) {
        if (llmIntent.client   && !intent.company)  intent.company  = llmIntent.client;
        if (llmIntent.category && !intent.product)  intent.product  = llmIntent.category;
        if (llmIntent.fileType && !intent.docType)  intent.docType  = llmIntent.fileType;
        if (llmIntent.dateAfter  && !intent.year)   intent.year     = llmIntent.dateAfter;
      }
    }

    // Apply user-toggled-off intent chips so X button actually changes search behaviour
    const ignoreIntents = Array.isArray(req.body.ignoreIntents) ? req.body.ignoreIntents : [];
    if (ignoreIntents.includes('dimensions') || ignoreIntents.includes('hasDimensionFormat')) {
        intent.dimensions = null;
        intent.isDimensionSearch = false;
        intent.isDimensionOnly = false;
        intent.isFormulaDimSearch = false;
    }
    if (ignoreIntents.includes('category')) { intent.product = null; intent.expandedKeywords = []; }
    if (ignoreIntents.includes('year'))     { intent.year = null; }
    if (ignoreIntents.includes('hp'))       { intent.hp = null; }
    if (ignoreIntents.includes('model'))    { intent.model = null; }

    console.log(`[SEARCH] Query: "${effectiveQuery}", Filters: { client: "${client || companyType}", project: "${project}", fileType: "${fileType}" }`);

    // Delegate execution to the Modular Architecture (use corrected query)
    const result = await SearchOrchestrator.executeSearch({ ...req.body, query: effectiveQuery }, intent);

    // Did-you-mean: if no results AND query has identifiable single keyword, suggest from chunks vocab
    let didYouMean = null;
    if ((!result.results || result.results.length === 0) && effectiveQuery && effectiveQuery !== '*') {
      try {
        const { suggestDidYouMean } = require('../utils/vocabularyIndex');
        const words = effectiveQuery.split(/\s+/).filter(w => w.length >= 4 && !/^\d+$/.test(w));
        if (words.length > 0) {
          // Suggest replacements for the first significant word that yields candidates
          for (const w of words) {
            const suggestions = await suggestDidYouMean(w, 3);
            if (suggestions.length > 0) {
              didYouMean = { original: w, suggestions, query: effectiveQuery.replace(w, suggestions[0]) };
              console.log(`[DID_YOU_MEAN] "${w}" → ${suggestions.join(', ')}`);
              break;
            }
          }
        }
      } catch (e) { console.warn('[DID_YOU_MEAN_ERROR]', e.message); }
    }

    res.json({ ...result, spellCorrection, didYouMean });
  } catch (err) {
    console.error('[MONGO_SEARCH_ERROR]:', err);
    res.status(500).json({ error: 'Search failed', details: err.message });
  }
});

/**
 * POST /api/semantic-search/click
 * Records a click event on a search result. Fire-and-forget — never blocks the user.
 * Stored in `search_clicks` collection for later learning-to-rank analysis.
 */
router.post('/click', async (req, res) => {
  try {
    const { query, docId, fileName, position, score } = req.body || {};
    if (!query || !docId) return res.json({ ok: false });
    const { getDb } = require('../db');
    const db = getDb();
    await db.collection('search_clicks').insertOne({
      query: String(query).slice(0, 500),
      docId: String(docId),
      fileName: fileName ? String(fileName).slice(0, 300) : null,
      position: typeof position === 'number' ? position : null,
      score: typeof score === 'number' ? score : null,
      created_at: new Date()
    }).catch(() => {});
    res.json({ ok: true });
  } catch {
    res.json({ ok: false });
  }
});

/**
 * GET /api/semantic-search/suggest?q=mecc
 * Lightweight autocomplete: returns up to 8 suggestions drawn from file_name and
 * search_blob. Used by the frontend to populate an as-you-type dropdown.
 */
router.get('/suggest', async (req, res) => {
  const q = (req.query.q || '').toString().trim();
  if (q.length < 2) return res.json({ suggestions: [] });

  try {
    const { getDb } = require('../db');
    const db = getDb();
    const safe = q.toLowerCase().replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&');
    const re = new RegExp(safe, 'i');

    // Pull a small set of matching chunks; aggregate unique file names.
    const docs = await db.collection('chunks')
      .find({ $or: [{ file_name: re }, { search_blob: re }] })
      .project({ file_name: 1, 'metadata.company': 1, 'metadata.product': 1 })
      .limit(40)
      .toArray()
      .catch(() => []);

    const seen = new Set();
    const suggestions = [];
    for (const d of docs) {
      if (d.file_name && !seen.has(d.file_name.toLowerCase())) {
        seen.add(d.file_name.toLowerCase());
        suggestions.push({ type: 'file', value: d.file_name });
        if (suggestions.length >= 8) break;
      }
    }
    // Top up with company/product matches if we have room
    if (suggestions.length < 8) {
      for (const d of docs) {
        const co = d.metadata?.company;
        if (co && re.test(co) && !seen.has(co.toLowerCase())) {
          seen.add(co.toLowerCase());
          suggestions.push({ type: 'company', value: co });
          if (suggestions.length >= 8) break;
        }
      }
    }
    res.json({ suggestions });
  } catch (err) {
    console.error('[SUGGEST_ERROR]', err.message);
    res.json({ suggestions: [] });
  }
});

module.exports = router;
