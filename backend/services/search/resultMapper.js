'use strict';

const { ObjectId } = require('mongodb');
const { buildFileTypeRegex } = require('./searchUtils');

/**
 * Extracts up to N short snippets from a text where query terms occur.
 * Each snippet centers on a match and is ~120 chars wide. Non-overlapping.
 * Returns array of { text, position } sorted by appearance.
 */
function extractMatchSnippets(text, queryWords, maxSnippets = 3, snippetWidth = 120) {
    if (!text || !queryWords || queryWords.length === 0) return [];
    const lower = text.toLowerCase();
    const matchPositions = [];
    for (const qw of queryWords) {
        if (!qw || qw.length < 2) continue;
        const safe = qw.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const re = new RegExp(safe, 'gi');
        let m;
        while ((m = re.exec(lower)) !== null) {
            matchPositions.push(m.index);
            if (matchPositions.length > 50) break; // safety cap
        }
    }
    if (matchPositions.length === 0) return [];
    matchPositions.sort((a, b) => a - b);

    // Greedy non-overlapping selection
    const snippets = [];
    const half = Math.floor(snippetWidth / 2);
    for (const pos of matchPositions) {
        if (snippets.length >= maxSnippets) break;
        const start = Math.max(0, pos - half);
        const end = Math.min(text.length, pos + half);
        if (snippets.some(s => Math.abs(s.position - pos) < snippetWidth * 0.7)) continue;
        let snippet = text.slice(start, end).replace(/\s+/g, ' ').trim();
        if (start > 0) snippet = '…' + snippet;
        if (end < text.length) snippet = snippet + '…';
        snippets.push({ text: snippet, position: pos });
    }
    return snippets;
}

/**
 * Sorts paginated hits, fetches parent documents, applies post-filters, and clips score gaps.
 * Returns { finalMapped, serviceStatus, noResults }.
 */
async function mapResults({ paginated, intent, params, queryWords, db, vectorHits, specifiedAxes }) {
    const { fileType, sortBy, fileNameAllowlist } = params;
    const serviceStatus = {
        ai_search: vectorHits.length > 0,
        vector_db: vectorHits.length > 0 ? 'Active' : 'Offline'
    };

    // Sort by dimension accuracy for dimension queries; by finalScore+vector otherwise.
    // When scores saturate at 100 (many top results all reach the cap), use a layered tie-break:
    //   1. struct_phrase_bonus    — spec table contains the residual phrase (strongest signal)
    //   2. spec_phrase_bonus      — chunk_text contains the residual phrase as substring
    //   3. product_filename_bonus — files with the product phrase in their filename
    //   4. cluster_match_bonus    — files with all keywords clustered tightly
    //   5. vector_score           — semantic similarity as the last tiebreaker
    const tieBreak = (a, b) => {
        const sp = (b.debug_info?.struct_phrase_bonus || 0) - (a.debug_info?.struct_phrase_bonus || 0);
        if (sp !== 0) return sp;
        const cp = (b.debug_info?.spec_phrase_bonus || 0) - (a.debug_info?.spec_phrase_bonus || 0);
        if (cp !== 0) return cp;
        const pfb = (b.debug_info?.product_filename_bonus || 0) - (a.debug_info?.product_filename_bonus || 0);
        if (pfb !== 0) return pfb;
        const clu = (b.debug_info?.cluster_match_bonus || 0) - (a.debug_info?.cluster_match_bonus || 0);
        if (clu !== 0) return clu;
        return (b.debug_info?.vector_score || 0) - (a.debug_info?.vector_score || 0);
    };
    if (intent.isDimensionSearch || intent.isDimensionOnly) {
        paginated.sort((a, b) => {
            // When the user typed a product name (e.g. "4m paint booth"), the product is the
            // primary intent and the dimension is a refinement. Files whose FILENAME contains
            // the product phrase should rank above files with better dim-fit but no product in
            // their name. Without this, "4m paint booth" would surface CRI PUMP (4m match,
            // no paint booth in filename) above DMN Paint booth.pdf.
            if (intent.product) {
                const pfb = (b.debug_info?.product_filename_bonus || 0) - (a.debug_info?.product_filename_bonus || 0);
                if (pfb !== 0) return pfb;
            }
            const dimDiff = (b.debug_info?.dimension_score || 0) - (a.debug_info?.dimension_score || 0);
            if (Math.abs(dimDiff) > 0.1) return dimDiff;
            const scoreDiff = b.finalScore - a.finalScore;
            if (Math.abs(scoreDiff) > 1.0) return scoreDiff;
            return tieBreak(a, b);
        });
    } else {
        paginated.sort((a, b) => {
            const scoreDiff = b.finalScore - a.finalScore;
            if (Math.abs(scoreDiff) > 1.0) return scoreDiff;
            return tieBreak(a, b);
        });
    }

    const parentDocIds = paginated.map(p => p.id).filter(id => id && id !== 'null' && id !== 'undefined');
    if (parentDocIds.length === 0) {
        return { finalMapped: [], serviceStatus, noResults: true };
    }

    let finalMapped = [];
    try {
        const parentDocs = await db.collection('documents').find({
            $or: [
                { _id: { $in: parentDocIds.filter(v => /^[0-9a-fA-F]{24}$/.test(v)).map(v => new ObjectId(v)) } },
                { id: { $in: parentDocIds.map(v => (typeof v === 'string' && !isNaN(v)) ? Number(v) : v) } },
                { original_id: { $in: parentDocIds } }
            ]
        }).toArray();

        const docMap = new Map();
        parentDocs.forEach(d => {
            if (d._id) docMap.set(String(d._id), d);
            if (d.id)  docMap.set(String(d.id), d);
            if (d.original_id) docMap.set(String(d.original_id), d);
        });

        // Fetch structured_rows from chunk_0 for each result file — these are the spec
        // tables extracted at ingest time. Indexed by file_name for resilience to the
        // varying id conventions (document_id / file_id / file_name).
        const fileNames = paginated.map(p => p.file_name).filter(Boolean);
        const structuredMap = new Map();
        if (fileNames.length > 0) {
            const chunk0s = await db.collection('chunks')
                .find({
                    file_name: { $in: fileNames },
                    chunk_index: 0,
                    structured_rows: { $exists: true, $ne: [] }
                })
                .project({ file_name: 1, structured_rows: 1 })
                .toArray()
                .catch(() => []);
            chunk0s.forEach(c => {
                if (c.file_name && Array.isArray(c.structured_rows)) {
                    structuredMap.set(c.file_name, c.structured_rows);
                }
            });
        }

        finalMapped = paginated.map(p => {
            if (p.isAsset) {
                return {
                    id: p.id, name: p.name, path: p.path, date: p.date,
                    client: p.client, project: p.project, tags: p.tags,
                    chunk_text: p.chunk_text, score: p.finalScore || 15,
                    matchCount: 1, totalKeywords: 1, isAsset: true
                };
            }
            const fullDoc  = docMap.get(String(p.id)) || {};
            const cov      = p.wordCoverageRatio || 0;
            const matchType = cov === 1.0 ? 'exact' : cov >= 0.6 ? 'high' : cov > 0 ? 'partial' : 'low';
            // Build multi-line snippet array from chunk_text (and fall back to extracted_text)
            const snippetSource = p.chunk_text || fullDoc.extracted_text || '';
            const snippets = extractMatchSnippets(snippetSource, queryWords, 3, 140);
            // Attach structured spec table (from chunk_0) if available
            const structured_rows = p.file_name ? (structuredMap.get(p.file_name) || null) : null;
            return {
                ...p, ...fullDoc,
                chunk_text:    p.chunk_text,
                extractedText: fullDoc.extracted_text || p.extractedText || '',
                snippets,                          // [{text, position}, ...] up to 3 highlighted snippets
                structured_rows,                   // extracted spec table from chunk_0 if present
                score:         parseFloat((p.finalScore || 0).toFixed(2)),
                matchCount:    p.matchCount,
                totalKeywords: p.totalKeywords,
                matchType,
                matchedTerms:  Math.round(cov * (queryWords.length || 0)),
                totalTerms:    queryWords.length,
            };
        });
    } catch (mapErr) {
        console.error('[MAPPING_ERROR]', mapErr.message);
        finalMapped = paginated;
    }

    // Hard post-filter: enforce UI filter selections on the final result set
    const ftRegexPost = buildFileTypeRegex(fileType);
    if (ftRegexPost) {
        const before = finalMapped.length;
        finalMapped  = finalMapped.filter(r => ftRegexPost.test(r.name || r.file_name || ''));
        if (finalMapped.length < before)
            console.log(`[FILETYPE_POSTFILTER] ${before} → ${finalMapped.length} (kept: ${fileType})`);
    }
    // Strict fileName allowlist — resolved upstream from doc_metadata (user-entered fields only).
    // Replaces the previous regex-based client/project/product/material filters that leaked
    // extracted-text matches. If a fileName isn't in the allowlist, it didn't survive the
    // user-entered metadata filter and must be dropped here regardless of relevance score.
    if (fileNameAllowlist && fileNameAllowlist.size > 0) {
        const before = finalMapped.length;
        finalMapped = finalMapped.filter(r => fileNameAllowlist.has(r.name || r.file_name));
        if (finalMapped.length < before)
            console.log(`[ALLOWLIST_POSTFILTER] ${before} → ${finalMapped.length}`);
    }

    // Top-N precision cap — when the user enters MORE THAN 3 REAL keywords (excluding
    // dimensions, numbers, units, axis labels), only surface the TOP 5 best-scored matches.
    // A strict ≥90% coverage filter often returned zero on real queries; capping to top 5
    // keeps results focused on the strongest matches without the empty-set risk. Results
    // are already sorted by score upstream, so a simple slice is sufficient.
    const realKeywords = (queryWords || []).filter(w => {
        if (!w || w.length < 2) return false;
        if (/^\d/.test(w)) return false;                            // "2000", "10mm", numbers/dims
        if (/^(mm|cm|m|kw|hp|cfm|kg|ton|tonne|rpm|bar|psi)$/i.test(w)) return false; // bare units
        if (/^[lwhd]$/i.test(w)) return false;                      // axis labels
        return true;
    });
    if (realKeywords.length > 3 && finalMapped.length > 5) {
        const before = finalMapped.length;
        finalMapped = finalMapped.slice(0, 5);
        console.log(`[TOP5_PRECISION_CAP] ${before} → 5 (${realKeywords.length} real keywords: ${realKeywords.join(', ')})`);
    }

    // Spec-phrase precedence gate — when the query has a residual spec phrase (e.g.
    // "water wall" in "water wall paint booth 2m height"), files that contain the phrase
    // must rank above files that don't, regardless of dim score. This prevents a sub-variant
    // query from degrading into a base-product query when a dim is added. Global rule:
    // applies to any phrase the parser captured after stripping product/modifier/dim/year.
    if (Array.isArray(intent.specPhrases) && intent.specPhrases.length > 0) {
        const withPhrase = finalMapped.filter(r =>
            (r.debug_info?.spec_phrase_bonus || 0) > 0 ||
            (r.debug_info?.struct_phrase_bonus || 0) > 0 ||
            (r.debug_info?.meta_phrase_bonus || 0) > 0
        );
        if (withPhrase.length > 0 && withPhrase.length < finalMapped.length) {
            const before = finalMapped.length;
            finalMapped = withPhrase;
            console.log(`[SPEC_PHRASE_GATE] ${before} → ${withPhrase.length} (kept only files matching spec phrase: ${intent.specPhrases.join(' | ')})`);
        }
    }

    // Dim-strict top-3 cap — when the user wrote a dim query (3-axis formula OR ≥2 specified
    // axes), only the closest dimension matches surface. Check both intent.dimensions and
    // intent.isFormulaDimSearch because the orchestrator's soft fallback demotes
    // intent.dimensions=null when no chunk passes dim tolerance, but isFormulaDimSearch still
    // tells us "user typed a dim query — be strict about it".
    const userTypedDimQuery = !!(intent.dimensions || intent.isFormulaDimSearch || specifiedAxes >= 2);
    if (userTypedDimQuery && finalMapped.length > 3) {
        const before = finalMapped.length;
        finalMapped.sort((a, b) => {
            // When a spec phrase exists, files containing the phrase rank before files without
            // it. This is a SECONDARY safeguard — the gate above usually drops non-matchers.
            if (Array.isArray(intent.specPhrases) && intent.specPhrases.length > 0) {
                const ap = (a.debug_info?.spec_phrase_bonus || 0) + (a.debug_info?.struct_phrase_bonus || 0) + (a.debug_info?.meta_phrase_bonus || 0);
                const bp = (b.debug_info?.spec_phrase_bonus || 0) + (b.debug_info?.struct_phrase_bonus || 0) + (b.debug_info?.meta_phrase_bonus || 0);
                if ((ap > 0) !== (bp > 0)) return (bp > 0 ? 1 : 0) - (ap > 0 ? 1 : 0);
            }
            const da = a.debug_info?.dimension_score || 0;
            const db = b.debug_info?.dimension_score || 0;
            if (Math.abs(da - db) > 0.05) return db - da;     // dim score first
            return (b.score || 0) - (a.score || 0);            // tiebreaker: overall score
        });
        finalMapped = finalMapped.slice(0, 3);
        console.log(`[DIM_STRICT_CAP] ${before} → 3 (sorted by dimension_score desc)`);
    }

    // Score-gap clipping: drop results whose score falls more than 35% below the top result
    const preClipLength = finalMapped.length;
    const applyClipping = finalMapped.length > 1 && (
        specifiedAxes > 0 ||
        intent.singleDimSearch ||
        (intent.isFormulaDimSearch && !intent.dimensions && !intent.singleDimSearch)
    );
    if (applyClipping) {
        const topScore  = finalMapped[0].score;
        const threshold = topScore * 0.65;
        const clipped   = finalMapped.filter(r => r.score >= threshold);
        finalMapped     = clipped.length > 0 ? clipped : finalMapped.slice(0, 1);
        if (finalMapped.length < preClipLength)
            console.log(`[SCORE_GAP_CLIP] ${preClipLength} → ${finalMapped.length} (top: ${topScore.toFixed(1)}, threshold: ${threshold.toFixed(1)})`);
    }

    // User-selected sort override (default: relevance, already applied above)
    if (sortBy && sortBy !== 'relevance') {
        const getDateValue = (r) => {
            const candidates = [r.date, r.created_at, r.metadata?.year, r.year];
            for (const c of candidates) {
                if (!c) continue;
                const t = (typeof c === 'number' && c < 9999) ? new Date(`${c}-01-01`).getTime() : new Date(c).getTime();
                if (!isNaN(t)) return t;
            }
            return 0;
        };
        if (sortBy === 'date_desc') {
            finalMapped.sort((a, b) => getDateValue(b) - getDateValue(a));
        } else if (sortBy === 'date_asc') {
            finalMapped.sort((a, b) => getDateValue(a) - getDateValue(b));
        } else if (sortBy === 'name_asc') {
            finalMapped.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
        } else if (sortBy === 'name_desc') {
            finalMapped.sort((a, b) => (b.name || '').localeCompare(a.name || ''));
        }
    }

    return { finalMapped, serviceStatus, noResults: false };
}

module.exports = { mapResults };
