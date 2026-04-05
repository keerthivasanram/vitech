/**
 * Escapes regex characters to prevent ReDoS.
 */
const escapeRegex = (text) => (text || '').replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&');

/**
 * Builds the base metadata filter query (company, project, fileType).
 * These act as STRICT AND requirements (e.g. Must be within client X).
 */
const buildFilterQuery = (filters = {}) => {
    const { companyType, project, fileType } = filters;
    let q = {};
    if (companyType && companyType.trim()) {
        q.client = { $regex: escapeRegex(companyType.trim()), $options: 'i' };
    }
    if (project && project.trim()) {
        q.project = { $regex: escapeRegex(project.trim()), $options: 'i' };
    }
    if (fileType && fileType.trim()) {
        q.name = { $regex: `\\.${escapeRegex(fileType.trim())}$`, $options: 'i' };
    }
    return q;
};

/**
 * Combines precise metadata extraction with powerful MongoDB $text search 
 * for maximum performance and relevance mapping.
 */
const buildKeywordConditions = (searchString, originalQuery, intent) => {
    let metadataOrConditions = [];

    // 1. Extracted Machine Category Mappings
    if (intent.category) {
        const catSafe = escapeRegex(intent.category);
        metadataOrConditions.push({ machine_category: { $regex: catSafe, $options: 'i' } });
    }

    // 2. Extracted Model Mappings
    if (intent.model) {
        const modSafe = escapeRegex(intent.model);
        metadataOrConditions.push({ technical_model: { $regex: modSafe, $options: 'i' } });
    }

    // 3. Explicit Dimensions & Numeric Targeting (High Precision)
    if (intent.dimensions) {
        const { L, W, H } = intent.dimensions;
        const numericConditions = [];
        
        if (L) numericConditions.push({ length_mm: { $gte: L - 100, $lte: L + 100 } });
        if (W) numericConditions.push({ width_mm: { $gte: W - 100, $lte: W + 100 } });
        if (H) numericConditions.push({ height_mm: { $gte: H - 100, $lte: H + 100 } });

        if (numericConditions.length > 0) {
            metadataOrConditions.push({ $and: numericConditions });
        }

        // 3.1 Literal Placeholder Support (e.g., finding "SIZE : L X W X H")
        if (originalQuery.toUpperCase().includes('L X W X H') || originalQuery.toUpperCase().includes('SIZE')) {
            metadataOrConditions.push({ name: { $regex: 'L[ xX*]*W[ xX*]*H', $options: 'i' } });
            metadataOrConditions.push({ extracted_text: { $regex: 'L[ xX*]*W[ xX*]*H', $options: 'i' } });
        }

        // Filename fallback for dimensions
        const dims = [];
        if (L) dims.push(L.toString());
        if (W) dims.push(W.toString());
        if (H) dims.push(H.toString());
        
        dims.forEach(d => {
            metadataOrConditions.push({ name: { $regex: escapeRegex(d), $options: 'i' } });
        });
    }
    
    // 4. Final Query Assembly
    // If we have strong metadata (like dimensions), we prioritize a metadata OR query
    // We avoid putting $text inside $or blocks with $and/$regex as it often crashes the Mongo planner
    if (metadataOrConditions.length > 0) {
        return [{ $or: metadataOrConditions }];
    }

    // fallback to broad text search if no specific metadata was extracted
    if (originalQuery && originalQuery.length < 100) {
        return [{ $text: { $search: `"${originalQuery}" ${originalQuery}` } }];
    }

    return [];
};

/**
 * Creates the final preflight MongoDB query securely
 */
const buildPreflightQuery = (filters, searchString, originalQuery, intent) => {
    let preflightQ = buildFilterQuery(filters);
    const andConditions = buildKeywordConditions(searchString, originalQuery, intent);

    if (andConditions.length > 0) {
        if (Object.keys(preflightQ).length > 0) {
            preflightQ = { $and: [ ...andConditions, preflightQ ] };
        } else {
            preflightQ = { $and: andConditions };
        }
    }
    
    return preflightQ;
};

module.exports = {
    escapeRegex,
    buildFilterQuery,
    buildPreflightQuery
};
