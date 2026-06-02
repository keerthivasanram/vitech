/**
 * Normalizes, deduplicates, and filters search results securely.
 */
class RankingEngine {
    constructor() {
        this.uniqueDocs = new Map();
    }

    /**
     * Integrates preflight metadata hits with a flat 200.0 score.
     */
    addPreflightMatches(matchedDocs) {
        matchedDocs.forEach(d => {
            const id = d._id.toString();
            this._addOrUpdateHit(id, d, 200.0, `[Metadata Match]`);
        });
    }

    /**
     * Integrates AI semantic hits and links them to their parent documents.
     */
    addSemanticMatches(semanticHits, documentMap) {
        semanticHits.forEach(hit => {
            const docId = hit.document_id ? hit.document_id.toString() : hit.file ? hit.file.toString() : null;
            if (!docId) return;

            const doc = documentMap.get(docId) || documentMap.get(hit.document_id) || documentMap.get(hit.file);
            if (doc) {
                // Ensure we handle finalScore properly
                const score = hit.finalScore ? hit.finalScore : hit.score * 100;
                this._addOrUpdateHit(doc._id.toString(), doc, score, hit.chunk_text || hit.text);
            }
        });
    }

    /**
     * Safely adds or updates the best scoring chunk to prevent worse matches overwriting better ones.
     *
     * Score saturation: when both chunks of the same file reach the score cap (100/1000) due to
     * many bonuses summing past the denominator, raw equality would freeze the first-arrived chunk.
     * On a strict-equal score, prefer the chunk with the higher dimension_score in debug_info —
     * for a dim query, the dim-matching chunk MUST be the representative for that file even if
     * other chunks reach the same saturated overall score.
     */
    _addOrUpdateHit(docIdStr, docData, score, chunkText) {
        const existing = this.uniqueDocs.get(docIdStr);
        if (!existing) {
            this.uniqueDocs.set(docIdStr, { ...docData, score: score, chunk_text: chunkText });
            return;
        }
        if (existing.score < score) {
            this.uniqueDocs.set(docIdStr, { ...docData, score: score, chunk_text: chunkText });
            return;
        }
        if (existing.score === score) {
            const existingDim = existing.debug_info?.dimension_score || 0;
            const newDim      = docData.debug_info?.dimension_score || 0;
            if (newDim > existingDim) {
                this.uniqueDocs.set(docIdStr, { ...docData, score: score, chunk_text: chunkText });
            }
        }
    }

    /**
     * Applies hard metadata filters natively in memory (only if not handled by DB).
     */
    applyHardFilters(companyType, project, fileType) {
        // We will do a robust check, using safe logic
        for (const [id, doc] of this.uniqueDocs.entries()) {
            if (fileType && fileType.trim()) {
                const ftRegex = new RegExp(`\\.${escapeRegex(fileType.trim())}$`, 'i');
                if (!ftRegex.test(doc.name)) {
                    this.uniqueDocs.delete(id);
                    continue; // Skip further checks
                }
            }
            if (companyType && companyType.trim()) {
                const ct = companyType.trim().toLowerCase();
                if (!doc.client || !doc.client.toLowerCase().includes(ct)) {
                    this.uniqueDocs.delete(id);
                    continue;
                }
            }
            if (project && project.trim()) {
                const pt = project.trim().toLowerCase();
                if (!doc.project || !doc.project.toLowerCase().includes(pt)) {
                    this.uniqueDocs.delete(id);
                }
            }
        }
    }

    /**
     * Sorts, slices, and formats the output to match exact frontend requirements.
     */
    getPaginatedResults(offset = 0, limit = 10) {
        // Convert map to array and sort descending by score, breaking ties on dim/phrase signals
        // so saturation at score=100 doesn't degrade to insertion-order. Ties between two
        // 100-scored files are broken by:
        //   1. dimension_score    — a dim-matching chunk MUST rank above a rescued chunk
        //   2. phrase bonuses     — phrase-matching files above non-matching
        //   3. cluster_match      — clustered all-keyword hits above scattered
        const sortedDocs = Array.from(this.uniqueDocs.values())
            .sort((a, b) => {
                if (b.score !== a.score) return b.score - a.score;
                const aDim = a.debug_info?.dimension_score || 0;
                const bDim = b.debug_info?.dimension_score || 0;
                if (Math.abs(aDim - bDim) > 0.05) return bDim - aDim;
                const aPhrase = (a.debug_info?.spec_phrase_bonus || 0) + (a.debug_info?.struct_phrase_bonus || 0) + (a.debug_info?.meta_phrase_bonus || 0);
                const bPhrase = (b.debug_info?.spec_phrase_bonus || 0) + (b.debug_info?.struct_phrase_bonus || 0) + (b.debug_info?.meta_phrase_bonus || 0);
                if (aPhrase !== bPhrase) return bPhrase - aPhrase;
                const aCluster = a.debug_info?.cluster_match_bonus || 0;
                const bCluster = b.debug_info?.cluster_match_bonus || 0;
                return bCluster - aCluster;
            });

        // Slice pagination *early* to drop massive text objects to garbage collector
        const paginated = sortedDocs.slice(offset, offset + limit);

        return paginated.map(row => ({
            ...row,
            id: row.original_id || row._id.toString(),
            date: row.date ? new Date(row.date).toISOString().split('T')[0] : null,
            extractedText: row.extracted_text,
            finalScore: row.score // Map score -> finalScore for frontend if needed
        }));
    }
}

// Simple helper to escape regex for local filtering
const escapeRegex = (text) => (text || '').replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&');

module.exports = RankingEngine;
