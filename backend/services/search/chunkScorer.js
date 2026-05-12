'use strict';

const { parseDimensions } = require('../dimensionExtractor');
const { compareAxis } = require('./searchUtils');

// Returns a proximity bonus [0, 4] based on how close the matched keywords are within the chunk.
// Smaller span = higher bonus. Only meaningful when ≥2 keywords are present in the chunk.
function proximityBonus(text, keywords) {
    const positions = keywords
        .map(kw => text.indexOf(kw.toLowerCase()))
        .filter(pos => pos >= 0);
    if (positions.length < 2) return 0;
    const span = Math.max(...positions) - Math.min(...positions);
    if (span <= 30)  return 4.0; // adjacent — same sentence
    if (span <= 100) return 3.0; // same short paragraph
    if (span <= 300) return 2.0; // same section
    if (span <= 700) return 1.0; // same chunk, spread out
    return 0.5;
}

// Detects if the query dimensions appear as a CONTINUOUS sequence in the chunk text
// (e.g. "4m x 4m x 2.5m", "4000 x 4000 x 2500", "4×4×2.5"). This is what distinguishes
// a chunk that *literally* states the queried dimensions together from a chunk that
// happens to contain those numbers scattered across unrelated specifications.
// Returns [0, 5]: 5.0 = exact continuous sequence, 3.0 = within 50 chars, 0 = scattered or absent.
function dimensionSequenceBonus(chunkText, intent) {
    if (!intent.dimensions) return 0;
    const text = (chunkText || '').toLowerCase();
    if (!text) return 0;

    const dims = ['L', 'W', 'H']
        .map(k => intent.dimensions[k])
        .filter(v => v != null && v !== undefined);
    if (dims.length < 2) return 0;

    // Build separator: optional whitespace + (x|×|*|by) + optional whitespace
    const sep = '\\s*[x×X*]\\s*';

    // Pattern 1: meter form (each dim optionally followed by "m" / "mm" / unit)
    //   e.g. "4m x 4m x 2.5m"  or  "4 x 4 x 2.5 m"
    const mParts = dims.map(d => {
        // Allow exact value or ±2% variation, with optional m suffix
        const safe = String(d).replace(/\./g, '\\.');
        return `${safe}\\s*m?`;
    });
    const mRegex = new RegExp('\\b' + mParts.join(sep) + '\\b', 'i');

    // Pattern 2: millimeter form
    //   e.g. "4000 x 4000 x 2500"  or  "4000mm x 4000mm x 2500mm"
    const mmParts = dims.map(d => `${Math.round(d * 1000)}\\s*(?:mm)?`);
    const mmRegex = new RegExp('\\b' + mmParts.join(sep) + '\\b', 'i');

    if (mRegex.test(text) || mmRegex.test(text)) return 5.0;

    // Fallback: dimensions appear in the chunk but not as a continuous "A x B x C" string.
    // Reward when they're at least within a short span of each other.
    const findPos = (d) => {
        const mm = Math.round(d * 1000);
        const safe = String(d).replace(/\./g, '\\.');
        const idxM = text.search(new RegExp(`\\b${safe}\\s*m\\b`, 'i'));
        if (idxM >= 0) return idxM;
        const idxMm = text.search(new RegExp(`\\b${mm}\\b`, 'i'));
        return idxMm;
    };
    const positions = dims.map(findPos).filter(p => p >= 0);
    if (positions.length === dims.length) {
        const span = Math.max(...positions) - Math.min(...positions);
        if (span <= 50)  return 3.0;
        if (span <= 200) return 1.5;
        if (span <= 600) return 0.5;
    }
    return 0;
}

/**
 * Scores each chunk against the query intent and adds qualifying hits to the ranking engine.
 * Modifies ranking in place.
 */
function scoreChunks({ hitChunks, intent, queryWords, trimmedQuery, metadataMatchedIds, structuredRowDocIds, structuredLabelDocIds, rrfKeywordRank, rrfVectorRank, dimPassCache, db, ranking }) {
    // Pre-build exclusion regex for negative keywords (-foo) — matches across chunk_text, file_name, search_blob
    const excludeTerms = Array.isArray(intent.excludeTerms) ? intent.excludeTerms : [];
    const labelDocIds = structuredLabelDocIds || new Set();
    const kwRanks  = rrfKeywordRank || new Map();
    const vecRanks = rrfVectorRank  || new Map();
    // RRF constant (k=60 is the canonical value from the original RRF paper)
    const RRF_K = 60;

    for (const doc of hitChunks) {
        // Negative keyword filter — drop any chunk whose haystack contains an excluded term
        if (excludeTerms.length > 0) {
            const haystack = `${doc.file_name || ''} ${doc.chunk_text || ''} ${doc.search_blob || ''}`.toLowerCase();
            if (excludeTerms.some(t => haystack.includes(t))) continue;
        }
        // Self-heal: fix hasDimensions flag and dimension metadata on legacy chunks
        doc.metadata = doc.metadata || {};
        const hasStoredFlag      = doc.hasDimensions === true || doc.hasDimensions === false;
        const hasStoredDimsInMeta = !!(doc.metadata.dimensions?.length || doc.metadata.dimensions?.width || doc.metadata.dimensions?.height);
        const needsHeal = !hasStoredFlag || (doc.hasDimensions === false && !hasStoredDimsInMeta);
        if (needsHeal) {
            if (doc.hasDimensions !== false) doc.hasDimensions = false;
            setImmediate(() => {
                try {
                    const autoDims = parseDimensions(doc.chunk_text || doc.search_blob || '');
                    const hasDims  = !!(autoDims && (autoDims.L || autoDims.W || autoDims.H));
                    const dims     = hasDims ? { length: autoDims.L || null, width: autoDims.W || null, height: autoDims.H || null } : {};
                    db.collection('chunks').updateOne({ _id: doc._id }, {
                        $set: { hasDimensions: hasDims, 'metadata.hasDimensions': hasDims, 'metadata.dimensions': dims }
                    }).catch(() => {});
                } catch {}
            });
        }

        const breakdown = { product: 0, expansion: 0, company: 0, year: 0, dimensions: 0, keywords: 0 };

        // A) Product Match (+2.0)
        if (intent.product && doc.metadata && doc.metadata.product === intent.product) {
            breakdown.product = 2.0;
        }

        // B) Expansion Match (+0.5 per synonym, capped at 2.0)
        if (intent.expandedKeywords?.length > 0) {
            const blob = (doc.search_blob || '').toLowerCase();
            let matchCount = 0;
            intent.expandedKeywords.forEach(kw => { if (blob.includes(kw.toLowerCase())) matchCount++; });
            breakdown.expansion = Math.min(matchCount * 0.5, 2.0);
        }

        // C) Company & Year
        if (intent.company && doc.metadata?.company?.toLowerCase().includes(intent.company.toLowerCase())) {
            breakdown.company = doc.metadata.company.toLowerCase() === intent.company.toLowerCase() ? 4.0 : 2.0;
        }
        if (intent.company && breakdown.company === 0) {
            const blob = (doc.search_blob || '').toLowerCase();
            if (blob.includes(intent.company.toLowerCase())) breakdown.company = 1.0;
        }
        if (intent.year && doc.metadata && (String(doc.metadata.year) === String(intent.year))) {
            breakdown.year = 1.2;
        }

        // D) Dimension Similarity
        let dimension_score = 0;
        doc._dimAvgScore    = null;
        doc._dimAxisCount   = 0;
        doc._dimMatchedAxes = 0;

        if (intent.isDimensionSearch) {
            if (intent.isDiameterSearch && intent.diameter_mm) {
                // Path A: diameter / radius query
                const rawNums = [...(doc.chunk_text || doc.search_blob || '').matchAll(/\b(\d+(?:\.\d+)?)\s*(mm|cm|m)?\b/g)]
                    .map(m => {
                        let v = parseFloat(m[1]);
                        const u = (m[2] || '').toLowerCase();
                        if (u === 'cm') v *= 10;
                        if (u === 'm' && v < 100) v *= 1000;
                        return v;
                    }).filter(v => v > 0);
                if (rawNums.length > 0) {
                    const closest = rawNums.reduce((b, n) =>
                        Math.abs(n - intent.diameter_mm) < Math.abs(b - intent.diameter_mm) ? n : b, rawNums[0]);
                    dimension_score     = compareAxis(intent.diameter_mm, closest) * 3.3;
                    doc._dimAvgScore    = dimension_score / 3.3;
                    doc._dimAxisCount   = 1;
                    doc._dimMatchedAxes = doc._dimAvgScore >= 0.7 ? 1 : 0;
                }
            } else if (intent.isFormulaDimSearch && !intent.dimensions) {
                // Path B: formula pattern (L x W x H) with no parsed values — presence boost only
                dimension_score = doc.hasDimensions ? 2.5 : 0;
            } else if (intent.dimensions) {
                // Path C: L/W/H values parsed — read cached score from pre-filter
                const cached = dimPassCache.get(String(doc._id));
                dimension_score     = cached ? cached.dimScore         : 0;
                doc._dimAvgScore    = cached ? cached.dimAvgScore      : null;
                doc._dimAxisCount   = cached ? cached.dimAxisCount     : 0;
                doc._dimMatchedAxes = cached ? cached.dimMatchedAxes   : 0;
            } else {
                // Path D: soft presence signal
                dimension_score = doc.hasDimensions ? 1.0 : 0;
            }
        }

        // E) Keyword Coverage
        // chunk_text = this specific 2000-char window → full credit (1.0 per keyword)
        // search_blob = whole document aggregate → weak credit (0.25 per keyword)
        // This prevents "paint" on page 1 + "booth" on page 10 from scoring as if co-located.
        // When productKeywords is empty (entire query consumed as product name),
        // fall back to product name words so scoring still fires for relevant docs.
        const effectiveKeywords = (intent.productKeywords?.length > 0)
            ? intent.productKeywords
            : (intent.product
                ? intent.product.toLowerCase().split(/\s+/).filter(w => w.length >= 3)
                : []);
        let matchCount      = 0;
        let chunkMatchCount = 0; // keywords found in THIS specific chunk
        let keywordCoverage = 0;
        const totalKeywords = effectiveKeywords.length;

        if (totalKeywords > 0) {
            const chunkText = (doc.chunk_text || '').toLowerCase();
            const docBlob   = (doc.search_blob || '').toLowerCase();
            effectiveKeywords.forEach(kw => {
                const lower = kw.toLowerCase();
                if (chunkText.includes(lower)) {
                    matchCount++;       // full credit: keyword is in this specific chunk
                    chunkMatchCount++;
                } else if (docBlob.includes(lower)) {
                    matchCount += 0.25; // weak credit: keyword elsewhere in the document
                }
            });
            keywordCoverage = matchCount / totalKeywords;
            breakdown.keywords += keywordCoverage * 1.5;
            // Full-match bonus only when ALL keywords are found IN THIS CHUNK (not scattered)
            if (chunkMatchCount === totalKeywords) breakdown.keywords += 2.5;
        }

        // E-post) Chunk co-occurrence gate: for multi-keyword queries, enough keywords must
        // appear in THIS chunk's text — not spread across unrelated document sections.
        // "paint booth" (2 kws): at least 1 must be in this chunk
        // "paint booth 3000mm" (3 kws): at least 2 (60%) must be in this chunk
        // Dimension searches bypass this gate — the pre-filter handles their eligibility.
        if (!intent.isDimensionSearch && effectiveKeywords.length >= 2) {
            const chunkText   = (doc.chunk_text || '').toLowerCase();
            const inThisChunk = effectiveKeywords.filter(kw => chunkText.includes(kw.toLowerCase())).length;
            const required    = effectiveKeywords.length >= 3
                ? Math.ceil(effectiveKeywords.length * 0.6) // 60% for 3+ keyword queries
                : 1;                                         // at least 1 for 2-keyword queries
            if (inThisChunk < required) continue; // skip — keywords scattered across document
        }

        // Proximity score: how close are the matched keywords within this chunk?
        // Only meaningful for non-dimension keyword searches.
        let proximity_score = 0;
        if (!intent.isDimensionSearch && effectiveKeywords.length >= 2) {
            const chunkText   = (doc.chunk_text || '').toLowerCase();
            const inThisChunk = effectiveKeywords.filter(kw => chunkText.includes(kw.toLowerCase()));
            if (inThisChunk.length >= 2) {
                proximity_score = proximityBonus(chunkText, inThisChunk);
            }
        }

        // F) User Keyword Boost — whole-word match only (prevents generic words like "system"
        //    from matching stored phrases like "paint booth spray coating system")
        let user_keyword_boost = 0;
        if (Array.isArray(doc.user_keywords) && doc.user_keywords.length > 0 && queryWords.length > 0) {
            const ukLower  = doc.user_keywords.map(k => k.toLowerCase());
            const matched  = queryWords.filter(qw => {
                return ukLower.some(uk => {
                    const ukWords = uk.split(/[\s_-]+/);
                    return uk === qw || ukWords.includes(qw);
                });
            });
            if (matched.length > 0) {
                user_keyword_boost = (matched.length / queryWords.length) * 4.0;
                if (matched.length === queryWords.length) user_keyword_boost += 2.0;
            }
        }

        // G) Metadata Boost — conditional on keyword signal to avoid tag-only false positives
        let metadata_boost = 0;
        if (metadataMatchedIds && metadataMatchedIds.has(String(doc.document_id || doc.file_id || ''))) {
            if (totalKeywords === 0 || keywordCoverage > 0.3) metadata_boost = 3.0;
        }

        // H) Text Score — field-weighted (BM25F-style)
        // Different fields signal relevance differently:
        //   file_name match   = strong intent signal (user typed what's in the filename)  → ×3.0
        //   chunk_text match  = topical relevance in the specific passage                  → ×1.5
        //   search_blob match = general presence in the document                           → ×1.0
        let text_score = 0;
        const wordCoverageRatio = (trimmedQuery && trimmedQuery !== '*' && queryWords.length > 0) ? 1.0 : 0;
        if (trimmedQuery && trimmedQuery !== '*' && queryWords.length > 0) {
            const fileName  = (doc.file_name || '').toLowerCase();
            const chunkText = (doc.chunk_text || '').toLowerCase();
            const docBlob   = (doc.search_blob || '').toLowerCase();
            const mongoTfIdf = Math.min((doc.score || 0) / 15, 1.0) * 4.0;

            let weightedFreq = 0;
            for (const qw of queryWords) {
                const safe = qw.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                const re = new RegExp(safe, 'g');
                weightedFreq += (fileName.match(re)  || []).length * 3.0;
                weightedFreq += (chunkText.match(re) || []).length * 1.5;
                weightedFreq += (docBlob.match(re)   || []).length * 1.0;
            }
            const avgWeighted = weightedFreq / queryWords.length;
            const freqScore = Math.min(avgWeighted / 7.0, 1.0) * 4.0; // saturates at ~7 weighted matches/word
            text_score = mongoTfIdf + freqScore;
        }

        // I) Filename Score
        let filename_score = 0;
        if (queryWords.length > 0 && doc.file_name) {
            const filenameLower = doc.file_name.toLowerCase().replace(/\.[^.]+$/, '');
            const inName = queryWords.filter(w => filenameLower.includes(w.toLowerCase()));
            if (inName.length === queryWords.length) filename_score = 8;
            else if (inName.length > 0) filename_score = inName.length * 2;
        }

        // J0) Range Boost — for queries with explicit ranges ("5000-7000 cfm").
        // Scan the chunk text for any number matching the unit; if it falls inside the range, boost.
        let range_boost = 0;
        const ranges = Array.isArray(intent.ranges) ? intent.ranges : [];
        if (ranges.length > 0) {
            const rawHayRange = `${doc.search_blob || ''} ${doc.chunk_text || ''}`.toLowerCase();
            for (const rg of ranges) {
                // Build pattern: number followed (optionally) by the same unit
                const unitPart = rg.unit
                    ? `\\s*${rg.unit.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`
                    : '\\b';
                const re = new RegExp(`\\b(\\d+(?:\\.\\d+)?)\\b${unitPart}`, 'gi');
                let m, anyHit = false;
                while ((m = re.exec(rawHayRange)) !== null) {
                    const v = parseFloat(m[1]);
                    if (v >= rg.low && v <= rg.high) { anyHit = true; break; }
                }
                if (anyHit) range_boost += 4.0;
            }
            if (range_boost > 0) console.log(`[RANGE_HIT] ${doc.file_name} +${range_boost} for ${ranges.map(r => r.raw).join(', ')}`);
        }

        // J) Size Hint Boost — numeric proximity match
        let size_hint_boost = 0;
        const sizeHints = Array.isArray(intent.sizeHints) ? intent.sizeHints : [];
        if (sizeHints.length > 0) {
            const rawHaySize  = `${doc.search_blob || ''} ${doc.chunk_text || ''}`.toLowerCase();
            const normHaySize = rawHaySize
                .replace(/(\d+(?:\.\d+)?)\s*(mm|cm|m|inch|in|ft)/gi, (_, n, u) => n + u.toLowerCase())
                .replace(/[φøΦ°×]/g, ' ');
            for (const sh of sizeHints) {
                const shNum = parseFloat(sh);
                if (isNaN(shNum)) continue;
                const docNums = [...normHaySize.matchAll(/\b(\d+(?:\.\d+)?)(mm|cm|m)?\b/g)].map(m => {
                    let v = parseFloat(m[1]);
                    const u = (m[2] || '').toLowerCase();
                    if (u === 'cm') v *= 10;
                    if (u === 'm' && v < 100) v *= 1000;
                    return v;
                }).filter(v => v > 0);
                if (!docNums.length) continue;
                const closest  = docNums.reduce((b, n) =>
                    Math.abs(n - shNum) < Math.abs(b - shNum) ? n : b, docNums[0]);
                const pctDiff  = Math.abs(closest - shNum) / shNum;
                if      (pctDiff < 0.02) size_hint_boost += 8;
                else if (pctDiff < 0.05) size_hint_boost += 6;
                else if (pctDiff < 0.10) size_hint_boost += 4;
                else if (pctDiff < 0.20) size_hint_boost += 2;
            }
            if (size_hint_boost > 0) console.log(`[SIZE_HINT_HIT] ${doc.file_name} +${size_hint_boost} for ${sizeHints.join(',')}`);
        }

        // K) Companion Equipment Boost
        let companion_boost = 0;
        if (intent.companionEquipment?.length > 0) {
            const blob = (doc.search_blob || '').toLowerCase();
            if (intent.companionEquipment.some(eq => blob.includes(eq.toLowerCase()))) companion_boost = 1.5;
        }

        // K2) Structured-row LABEL match boost (any path): the doc's spec table has a row
        // whose LABEL matches one of the query keywords. Strong-ish signal (+6.0) because
        // the user's query term IS a known spec field — that's a clear intent match even if
        // the term doesn't textually appear in chunk_text (e.g. label is "Air Flow", query is "airflow").
        // The strongest label+value boost (+8.0) still only fires in the singleDimSearch path below.
        const _docKeyForStruct = String(doc.document_id || doc.file_id || doc.file_name || '');
        const struct_label_boost = labelDocIds.has(_docKeyForStruct) ? 6.0 : 0;
        if (struct_label_boost > 0) console.log(`[STRUCT_LABEL_HIT] ${doc.file_name} — query keyword matched a spec-row label`);

        // K3) Reciprocal Rank Fusion (RRF) bonus — rewards docs that appear high in BOTH
        // keyword retrieval AND vector retrieval (cross-method confidence). Each source
        // contributes 1/(60 + rank); doc appearing #1 in both: 1/61 + 1/61 ≈ 0.033. Scale ×120 → ~4.
        let rrf_bonus = 0;
        if (doc.file_name) {
            const kwR = kwRanks.has(doc.file_name) ? kwRanks.get(doc.file_name) : null;
            const vR  = vecRanks.has(doc.file_name) ? vecRanks.get(doc.file_name) : null;
            if (kwR !== null) rrf_bonus += 1 / (RRF_K + kwR);
            if (vR  !== null) rrf_bonus += 1 / (RRF_K + vR);
            rrf_bonus *= 120;  // scale into the same range as other boosts (0..~4)
            if (kwR !== null && vR !== null) console.log(`[RRF_BOTH] ${doc.file_name} kw#${kwR} vec#${vR} → +${rrf_bonus.toFixed(2)}`);
        }

        // L) Recency Boost — newer documents get a small tiebreaker boost (+0..2).
        // Uses metadata.year if present, else created_at, else document's date field.
        // Linear decay: current year → +2.0, 5+ years old → 0.
        let recency_boost = 0;
        const currentYear = new Date().getFullYear();
        let docYear = null;
        const metaYear = doc.metadata?.year;
        if (metaYear) {
            const y = parseInt(metaYear);
            if (!isNaN(y) && y > 1990 && y <= currentYear + 1) docYear = y;
        }
        if (!docYear && doc.created_at) {
            const d = new Date(doc.created_at);
            if (!isNaN(d.getTime())) docYear = d.getFullYear();
        }
        if (docYear) {
            const ageYears = Math.max(0, currentYear - docYear);
            if (ageYears <= 5) recency_boost = (5 - ageYears) / 5 * 2.0; // up to +2.0
        }

        // Intersection: size-hint / formula queries require at least one non-dimension keyword match
        if (intent.isDimensionSearch && !intent.dimensions) {
            const nonDimKeywords = (intent.productKeywords || []).filter(kw => !/^\d/.test(kw));
            if (nonDimKeywords.length > 0) {
                const haystack = `${doc.search_blob || ''} ${doc.file_name || ''}`.toLowerCase();
                if (!nonDimKeywords.some(kw => haystack.includes(kw.toLowerCase()))) continue;
            }
        }

        // Company hard filter for hybrid dimension+company queries
        if (intent.company && (intent.dimensions || intent.singleDimSearch)) {
            const co = intent.company.toLowerCase();
            if (!(doc.file_name || '').toLowerCase().includes(co) &&
                !(doc.metadata?.company || '').toLowerCase().includes(co) &&
                !(doc.search_blob || '').toLowerCase().includes(co)) continue;
        }

        // Skip pure-noise chunks (nothing matched at all)
        if (totalKeywords > 0 && matchCount === 0 && wordCoverageRatio === 0 && filename_score === 0 && size_hint_boost === 0) continue;

        // Final Weighted Scoring
        const keyword_score = breakdown.product + breakdown.expansion + breakdown.company + breakdown.year + breakdown.keywords + metadata_boost + companion_boost;
        let finalScore = 0;

        if (!trimmedQuery || trimmedQuery === '*') {
            finalScore = 100; // browse-all: DB filter already applied

        } else if (intent.dimensions) {
            // Dimension-led: dimension_score dominant; sequence bonus rewards chunks where
            // the queried dimensions appear as a LITERAL continuous string ("4m x 4m x 2.5m"),
            // not just scattered numbers that happen to match the values.
            const seq_bonus = dimensionSequenceBonus(doc.chunk_text, intent);
            if (seq_bonus >= 3.0) console.log(`[DIM_SEQ_HIT] ${doc.file_name} — literal dimension sequence found, +${seq_bonus}`);
            const rawScore = dimension_score * 6.0
                           + keyword_score   * 0.4
                           + text_score      * 0.2
                           + user_keyword_boost * 0.2
                           + seq_bonus       * 2.0
                           + struct_label_boost;       // small bonus when query keyword matches a spec-row label
            finalScore = Math.min(rawScore / 44, 1.0) * 100;

        } else if (intent.singleDimSearch && doc._anyAxisScore != null) {
            // Any-axis single-dimension: co-occurrence scoring (dim in same chunk = full boost)
            const chunkText = (doc.chunk_text || '').toLowerCase();
            const chunkHasDim = intent.singleDimValues.some(val => {
                const mmVal = Math.round(val * 1000);
                const hay   = (doc.chunk_text || doc.search_blob || '');
                const storedAxes = [
                    doc.metadata?.dimensions?.length,
                    doc.metadata?.dimensions?.width,
                    doc.metadata?.dimensions?.height
                ].filter(v => v != null);
                const structMatch = storedAxes.some(ax => Math.abs(ax - val) / Math.max(val, 0.001) < 0.20);
                const textMatch   = new RegExp(`\\b${val}\\s*(?:m\\b|meter|metre)`, 'i').test(hay) ||
                                    new RegExp(`\\b${mmVal}\\s*mm\\b`, 'i').test(hay);
                return structMatch || textMatch;
            });
            const effectiveDimScore = chunkHasDim ? doc._anyAxisScore : doc._anyAxisScore * 0.2;
            if (!chunkHasDim) console.log(`[CROSS_SECTION] ${doc.file_name} — dim in diff chunk, penalized score`);
            const dimBoost = effectiveDimScore * 4.0;
            const docKey   = String(doc.document_id || doc.file_id || doc.file_name || '');
            const structured_row_boost = structuredRowDocIds.has(docKey) ? 8.0 : 0;
            if (structured_row_boost > 0) console.log(`[STRUCT_ROW_HIT] ${doc.file_name} — label+value confirmed, boost applied`);

            // Concept-dimension link: boost chunks where the product concept AND the dimension
            // both appear in the same chunk (e.g. "paint booth 3000mm width").
            const chunkHasProductConcept = (intent.productKeywords || []).length > 0
                && intent.productKeywords.some(kw => chunkText.includes(kw.toLowerCase()));
            const concept_dim_bonus = (chunkHasDim && chunkHasProductConcept) ? 3.0 : 0;
            if (concept_dim_bonus > 0) console.log(`[CONCEPT_DIM_LINK] ${doc.file_name} — product+dimension co-located in chunk`);

            const rawScore = keyword_score + dimBoost + text_score * 0.3
                           + user_keyword_boost * 0.5 + filename_score * 0.3
                           + structured_row_boost + concept_dim_bonus;
            finalScore = Math.min(rawScore / 15, 1.0) * 100;

        } else if (intent.isDimensionSearch) {
            // Size-hint / formula-pattern / range-only: soft dimension signal.
            // When ranges are the PRIMARY signal (no parsed L/W/H or size hint), promote range_boost
            // so range-only queries like "blower 5000-7000 cfm" can clear the 70% threshold.
            const rangePrimary = Array.isArray(intent.ranges) && intent.ranges.length > 0 && !intent.dimensions && (!intent.singleDimValues || intent.singleDimValues.length === 0);
            const rangeWeight = rangePrimary ? 4.0 : 1.0;
            const rawScore = dimension_score * 4.0 + size_hint_boost * 2.0
                           + keyword_score + text_score * 0.5 + user_keyword_boost * 0.2 + filename_score * 0.5
                           + struct_label_boost + range_boost * rangeWeight + rrf_bonus;
            finalScore = Math.min(rawScore / 28, 1.0) * 100;

        } else {
            // Pure keyword/text: text_score dominant (×1.5); proximity rewards co-located terms;
            // recency adds a small tiebreaker; structured label match rewards spec-table labels;
            // RRF rewards docs ranking high in BOTH keyword + vector retrieval (cross-method).
            const rawScore = keyword_score + text_score * 1.5 + user_keyword_boost * 0.2
                           + filename_score + size_hint_boost + dimension_score * 0.5
                           + proximity_score + recency_boost + struct_label_boost + range_boost + rrf_bonus;
            finalScore = Math.min(rawScore / 24, 1.0) * 100;
        }

        if (dimension_score > 3.0) console.log(`[DIM_EXACT_HIT] ${doc.file_name} score: ${dimension_score.toFixed(2)}`);
        if (filename_score > 0)    console.log(`[FILENAME_HIT]  ${doc.file_name} score: ${filename_score}`);
        if (proximity_score > 2.0) console.log(`[PROXIMITY_HIT] ${doc.file_name} score: ${proximity_score.toFixed(1)} keywords adjacent`);

        if (finalScore > 70) {
            const docId = doc.document_id ? String(doc.document_id) : doc.file_id ? String(doc.file_id) : String(doc.file_name);
            ranking._addOrUpdateHit(docId, Object.assign({}, doc, {
                original_id: docId,
                matchCount,
                totalKeywords,
                wordCoverageRatio,
                debug_info: {
                    keyword_score:          parseFloat(keyword_score.toFixed(2)),
                    dimension_score:         parseFloat(dimension_score.toFixed(2)),
                    dimension_match_pct:     doc._dimAvgScore != null ? Math.round(doc._dimAvgScore * 100) : null,
                    dimension_axes_matched:  doc._dimMatchedAxes || 0,
                    dimension_axes_total:    doc._dimAxisCount   || 0,
                    text_score:              parseFloat(text_score.toFixed(2)),
                    filename_score:          parseFloat(filename_score.toFixed(2)),
                    size_hint_boost:         parseFloat(size_hint_boost.toFixed(2)),
                    proximity_score:         parseFloat(proximity_score.toFixed(2)),
                    dim_seq_bonus:           intent.dimensions ? parseFloat(dimensionSequenceBonus(doc.chunk_text, intent).toFixed(2)) : 0,
                    chunk_match_count:       chunkMatchCount,
                    wordCoverageRatio:        parseFloat(wordCoverageRatio.toFixed(2)),
                    matchCount,
                    totalKeywords
                }
            }), finalScore * 10, doc.chunk_text);
        }
    }
}

module.exports = { scoreChunks };
