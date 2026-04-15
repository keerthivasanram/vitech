const { ObjectId } = require('mongodb');
const { getDb } = require('../../db');
const RankingEngine = require('./RankingEngine');
const { extractKeywords } = require('../../utils/keywordExtractor');
const { parseDimensions } = require('../dimensionExtractor');

class SearchOrchestrator {
    
    /**
     * Executes the upgraded structured intent search with keyword intelligence.
     * Updated to support meters-based structured dimensions and absolute similarity sorting.
     */
    static async executeSearch(params, intent) {
        const { query, limit, offset, companyType, project, fileType } = params;
        const db = getDb();
        const limitInt = Number(limit) || 20;
        const offsetInt = Number(offset) || 0;
        const trimmedQuery = (query || '').trim();
        const requestStart = Date.now();
        
        console.log(`[INTENT_DETECTED] Product: ${intent.product} | Company: ${intent.company} | Year: ${intent.year} | DocType: ${intent.docType} | isDimensionOnly: ${intent.isDimensionOnly}`);

        // 1. Build Dynamic DB Query
        const conditionGroups = [];
        let dbQuery = {};
        
        // A) Basic Inclusion Filters
        if (intent.company) conditionGroups.push({ "metadata.company": new RegExp(`\\b${intent.company}\\b`, 'i') });
        if (intent.year) conditionGroups.push({ "metadata.year": Number(intent.year) || intent.year });
        if (intent.docType) conditionGroups.push({ "metadata.doc_type": intent.docType });
        
        // UI Explicit Filters
        if (companyType) {
            conditionGroups.push({ "metadata.company": new RegExp(companyType.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&'), 'i') });
        }
        if (project) {
            conditionGroups.push({ "metadata.project_no": new RegExp(project.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&'), 'i') });
        }
        if (fileType) {
            if (fileType === 'cad') {
                conditionGroups.push({ "file_name": new RegExp(`\\.(dwg|dxf|step|stp|iges|igs|stl|obj)$`, 'i') });
            } else if (fileType === 'images') {
                conditionGroups.push({ "file_name": new RegExp(`\\.(jpg|jpeg|png|gif|bmp|webp|tiff|tif|svg)$`, 'i') });
            } else {
                conditionGroups.push({ "file_name": new RegExp(`\\.${fileType.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&')}$`, 'i') });
            }
        }
        
        // Include any document that doesn't explicitly have hasDimensions: false
        if (intent.isDimensionSearch) {
             conditionGroups.push({ hasDimensions: { $ne: false } }); 
        }

        const productTerms = [...new Set([
            ...(intent.product ? [intent.product] : []),
            ...(intent.expandedKeywords || [])
        ])];

        if (productTerms.length > 0) {
            conditionGroups.push({
                $or: productTerms.map(kw => ({
                    search_blob: new RegExp(kw.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&'), 'i')
                }))
            });
        }

        // Use an $or for product keywords instead of $and so we don't zero-out results if a keyword is missing.
        // We will rely on the ranking engine to boost scores for chunks with MORE matching keywords.
        if (intent.productKeywords && intent.productKeywords.length > 0) {
            conditionGroups.push({
                $or: intent.productKeywords.map(kw => ({
                    search_blob: new RegExp(kw.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&'), 'i')
                }))
            });
        }

        // If it's a dimension search, make sure we actually fetch chunks that have the numbers!
        if (intent.isDimensionSearch && intent.dimensions) {
            const rawNumbers = trimmedQuery.match(/\b\d+(?:\.\d+)?\b/g) || [];
            if (rawNumbers.length > 0) {
                conditionGroups.push({
                    $or: rawNumbers.map(num => ({
                        search_blob: new RegExp(`\\b${num}\\b`, 'i')
                    }))
                });
            }
        }

        if (conditionGroups.length > 0) dbQuery.$and = conditionGroups;
        if (!trimmedQuery || trimmedQuery === '*') dbQuery = {}; 

        console.log(`[DB_QUERY] `, JSON.stringify(dbQuery, null, 2));

        const ranking = new RankingEngine();
        let hitChunks = [];
        let hitAssets = [];
        
        try {
            // Include Assets search for CAD and IMAGES
            if (!intent.isDimensionOnly && trimmedQuery !== '*') {
                const assetQuery = {};
                const assetConditions = [];
                if (companyType) assetConditions.push({ "metadata.client": new RegExp(companyType.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&'), 'i') });
                if (project) assetConditions.push({ "metadata.project": new RegExp(project.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&'), 'i') });
                if (fileType) {
                     if (fileType === 'cad') assetConditions.push({ "fileName": new RegExp(`\\.(dwg|dxf|step|stp|iges|igs|stl|obj)$`, 'i') });
                     else if (fileType === 'images') assetConditions.push({ "fileName": new RegExp(`\\.(jpg|jpeg|png|gif|bmp|webp|tiff|tif|svg)$`, 'i') });
                     else assetConditions.push({ "fileName": new RegExp(`\\.${fileType.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&')}$`, 'i') });
                } else if (trimmedQuery) {
                     assetConditions.push({
                         $or: [
                             { fileName: new RegExp(trimmedQuery.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&'), 'i') },
                             { "metadata.client": new RegExp(trimmedQuery.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&'), 'i') },
                             { "metadata.project": new RegExp(trimmedQuery.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&'), 'i') },
                             { "metadata.description": new RegExp(trimmedQuery.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&'), 'i') }
                         ]
                     });
                }
                if (assetConditions.length > 0) assetQuery.$and = assetConditions;
                hitAssets = await db.collection('assets').find(assetQuery).limit(50).toArray();
                
                // Add assets to ranking engine directly
                hitAssets.forEach(asset => {
                    ranking._addOrUpdateHit(String(asset._id), {
                        _id: String(asset._id),
                        original_id: asset.originalId || String(asset._id),
                        isAsset: true,
                        name: asset.fileName,
                        path: asset.filePath || asset.fileName, // Use filePath if available
                        date: asset.metadata?.uploadedAt || 'Recent',
                        client: asset.metadata?.client || 'Unknown',
                        project: asset.metadata?.project || 'General',
                        tags: ['Asset', asset.type],
                        chunk_text: asset.metadata?.description || `Asset file of type ${asset.type}`,
                        debug_info: { score: 1.5, type: 'asset' }
                    }, 15, `Asset file of type ${asset.type}`);
                });
            }

            // Increase limit because JS does the heavy filtering for dimensions & keywords.
            hitChunks = await db.collection('chunks').find(dbQuery).limit(400).toArray();
            
            // Fallback: If dimension-only query returned 0, try fetching any chunk with the exact numbers
            if (hitChunks.length === 0 && intent.isDimensionSearch) {
                 console.log(`[FALLBACK] hasDimensions match failed, retrying relaxed query...`);
                 const fallbackQuery = {};
                 const rawNumbers = trimmedQuery.match(/\b\d+(?:\.\d+)?\b/g) || [];
                 if (rawNumbers.length > 0) {
                     fallbackQuery.$or = rawNumbers.map(num => ({
                         search_blob: new RegExp(`\\b${num}\\b`, 'i')
                     }));
                 } else if (productTerms.length > 0) {
                     fallbackQuery.$or = productTerms.map(kw => ({
                         search_blob: new RegExp(kw.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&'), 'i')
                     }));
                 }
                 hitChunks = await db.collection('chunks').find(fallbackQuery).limit(400).toArray();
            }
        } catch (e) {
            console.error('[SEARCH_DB_ERROR]', e.message);
        }

        // 2. Structured Intelligence Scoring Matrix (Self-Healing for Legacy Docs)
        for (const doc of hitChunks) {
            try {
                // Self-Heal: If hasDimensions is missing, parse and update doc in background
                if (doc.hasDimensions === undefined || doc.hasDimensions === null) {
                    const autoDims = parseDimensions(doc.chunk_text || doc.search_blob || "");
                    const hasDims = !!(autoDims && (autoDims.L || autoDims.W || autoDims.H));
                    doc.hasDimensions = hasDims;
                    doc.metadata = doc.metadata || {};
                    doc.metadata.hasDimensions = hasDims;
                    if (hasDims) {
                        // NOTE: parseDimensions returns METERS, no need for /1000
                        doc.metadata.dimensions = {
                            length: autoDims.L || null,
                            width:  autoDims.W || null,
                            height: autoDims.H || null
                        };
                    }
                    // Background update (no await here for speed)
                    db.collection('chunks').updateOne({ _id: doc._id }, { $set: { 
                        hasDimensions: hasDims,
                        "metadata.hasDimensions": hasDims,
                        "metadata.dimensions": doc.metadata.dimensions
                    }}).catch(() => {});
                    console.log(`[SELF_HEAL] Indexed dimensions for legacy chunk: ${doc.file_name}`);
                }
            } catch (healErr) {
                console.warn(`[SELF_HEAL_FAIL] ${doc.file_name}:`, healErr.message);
            }

            const breakdown = { product: 0, expansion: 0, company: 0, year: 0, dimensions: 0, keywords: 0 };

            // A) Product Match (+2.0)
            if (intent.product && doc.metadata && doc.metadata.product === intent.product) {
                breakdown.product = 2.0;
            }

            // B) Expansion Match (+0.5 per)
            if (intent.expandedKeywords?.length > 0) {
                const blob = (doc.search_blob || '').toLowerCase();
                let matchCount = 0;
                intent.expandedKeywords.forEach(kw => { if (blob.includes(kw.toLowerCase())) matchCount++; });
                breakdown.expansion = Math.min(matchCount * 0.5, 2.0);
            }

            // C) Company & Year matching
            if (intent.company && doc.metadata?.company?.toLowerCase().includes(intent.company.toLowerCase())) {
                breakdown.company = doc.metadata.company.toLowerCase() === intent.company.toLowerCase() ? 1.5 : 0.8;
            }
            if (intent.year && doc.metadata && (String(doc.metadata.year) === String(intent.year))) {
                breakdown.year = 1.2;
            }

            // D) Dimension Similarity (Requirement: Meters based)
            let dimension_score = 0;
            if (intent.isDimensionSearch && doc.metadata?.dimensions) {
                const iDims = intent.dimensions; 
                const dDims = doc.metadata.dimensions;
                
                const compare = (qVal, dbVal) => {
                    if (qVal === null || qVal === undefined) return 1.0; 
                    if (!dbVal) return 0.2; 
                    const tolerance = 0.3; 
                    const diff = Math.abs(dbVal - qVal);
                    if (diff <= qVal * tolerance) return 1.0 - (diff / (qVal * tolerance)) * 0.5; 
                    if (diff <= qVal * 0.6) return 0.6;
                    return 0.1;
                };

                if (intent.isFormulaDimSearch) {
                    dimension_score = doc.hasDimensions ? 1.5 : 0;
                } else {
                    const sL = compare(iDims.L, dDims.L || dDims.length);
                    const sW = compare(iDims.W, dDims.W || dDims.width);
                    const sH = compare(iDims.H, dDims.H || dDims.height);
                    dimension_score = ((sL + sW + sH) / 3) * 1.3;
                    if (sL >= 0.9 && sW >= 0.9 && sH >= 0.9) dimension_score += 2.0; // EXACT match boost
                    else if (sL > 0.7 || sW > 0.7 || sH > 0.7) dimension_score += 0.5; // High partial match boost
                }
            }

            // E) Keywords Match Scoring Coverage
            let matchCount = 0;
            const totalKeywords = intent.productKeywords?.length || 0;
            
            if (totalKeywords > 0) {
                const blob = (doc.search_blob || '').toLowerCase();
                intent.productKeywords.forEach(kw => { 
                    if (blob.includes(kw.toLowerCase())) matchCount++; 
                });
                
                // 4. Remove irrelevant results
                if (matchCount === 0) {
                    continue; 
                }

                // 1. Compute keywordCoverage
                const keywordCoverage = matchCount / totalKeywords;

                // 3. Handle partial matches
                breakdown.keywords += keywordCoverage * 1.5;

                // 2. Boost full matches
                if (matchCount === totalKeywords) {
                    breakdown.keywords += 2.5;
                }
            }

            // F) Final Weighted Scoring
            const keyword_score = breakdown.product + breakdown.expansion + breakdown.company + breakdown.year + breakdown.keywords;
            let finalScore = 0;

            if (intent.isDimensionOnly) {
                // SHARP PRECISION: If dimensions don't match well (score < 0.5), skip for spec-only searches
                if (dimension_score < 0.5) continue;
                finalScore = dimension_score;
            } else {
                // 6. Combine with dimension scoring
                finalScore = keyword_score + (dimension_score * 0.5);
            }
            
            // Log details for exact dimension matching
            if (dimension_score > 3.0) console.log(`[DIM_EXACT_HIT] ${doc.file_name} match: ${dimension_score.toFixed(2)}`);

            if (finalScore > 0.1) {
                const docId = doc.document_id ? String(doc.document_id) : doc.file_id ? String(doc.file_id) : String(doc.file_name);
                ranking._addOrUpdateHit(docId, Object.assign({}, doc, { 
                    original_id: docId,
                    matchCount,
                    totalKeywords,
                    debug_info: {
                        keyword_score: parseFloat(keyword_score.toFixed(2)),
                        dimension_score: parseFloat(dimension_score.toFixed(2)),
                        matchCount,
                        totalKeywords
                    }
                }), finalScore * 10, doc.chunk_text);
            }
        }

        const paginated = ranking.getPaginatedResults(offsetInt, limitInt);
        
        // Final Sort: If dimension is the primary intent, sort strictly by dimension similarity
        if (intent.isDimensionOnly) {
            paginated.sort((a, b) => (b.debug_info?.dimension_score || 0) - (a.debug_info?.dimension_score || 0));
        } else {
            // First sort by matchCount (descending), then by finalScore
            paginated.sort((a, b) => {
                const diff = (b.matchCount || 0) - (a.matchCount || 0);
                if (diff !== 0) return diff;
                return b.finalScore - a.finalScore;
            });
        }

        const parentDocIds = paginated.map(p => p.id).filter(id => id && id !== 'null' && id !== 'undefined');
        if (parentDocIds.length === 0) {
            console.log(`[PIPELINE_DONE] No results found matching specifications.`);
            return { results: [], intent, service_status: { ai_search: false, vector_db: 'Disconnected' } };
        }

        let finalMapped = [];
        try {
            const parentDocs = await db.collection('documents').find({
                $or: [
                    { _id: { $in: parentDocIds.filter(v => /^[0-9a-fA-F]{24}$/.test(v)).map(v => new ObjectId(v)) } },
                    { id: { $in: parentDocIds.map(v => (typeof v === 'string' && !isNaN(v)) ? Number(v) : v) } },
                    { original_id: { $in: parentDocIds } }
                ]
            }, { projection: { extracted_text: 0 } }).toArray();

            const docMap = new Map();
            parentDocs.forEach(d => {
                if (d._id) docMap.set(String(d._id), d);
                if (d.id) docMap.set(String(d.id), d);
                if (d.original_id) docMap.set(String(d.original_id), d);
            });

            finalMapped = paginated.map(p => {
                if (p.isAsset) {
                    return {
                        id: p.id,
                        name: p.name,
                        path: p.path,
                        date: p.date,
                        client: p.client,
                        project: p.project,
                        tags: p.tags,
                        chunk_text: p.chunk_text,
                        score: p.finalScore || 15,
                        matchCount: 1,
                        totalKeywords: 1
                    };
                }
                const fullDoc = docMap.get(String(p.id)) || {};
                return {
                    ...p,
                    ...fullDoc,
                    chunk_text: p.chunk_text,
                    score: parseFloat((p.finalScore || 0).toFixed(2)),
                    matchCount: p.matchCount,
                    totalKeywords: p.totalKeywords
                };
            });
        } catch (mapErr) {
            console.error(`[MAPPING_ERROR]`, mapErr.message);
            finalMapped = paginated; // Fallback to basic hits if parent doc link fails
        }

        console.log(`[PIPELINE_DONE] Returned ${finalMapped.length} results | Duration: ${Date.now() - requestStart}ms`);
        return {
            results: finalMapped,
            intent,
            service_status: { ai_search: false, vector_db: 'Active (Proprietary Scorer)' }
        };
    }
}

module.exports = SearchOrchestrator;
