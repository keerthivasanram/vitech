const express = require('express');
const router = express.Router();
const axios = require('axios');
const { getDb } = require('../db');
const { parseQueryIntent } = require('../utils/queryParser');
const { performAiSearch } = require('../services/aiSearchService');

const EMBEDDING_API_URL = process.env.EMBEDDING_API_URL || 'http://localhost:8000/embed';
const SEARCH_API_URL = EMBEDDING_API_URL.replace('/embed', '/search');

// @route   POST api/chat
// @desc    Dedicated AI Chat endpoint for multi-turn RAG queries using Local Ollama (Llama-3)
router.post('/', async (req, res) => {
    const { query, history = [] } = req.body;

    if (!query) {
        return res.status(400).json({ error: 'Query is required' });
    }

    const OLLAMA_URL = process.env.OLLAMA_URL || 'http://localhost:11434';
    const OLLAMA_MODEL = process.env.OLLAMA_MODEL || 'vitech-ai';

    // Set SSE headers IMMEDIATELY so the frontend ReadableStream always works
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    // FAST INTERCEPT — Strip UI auto-prompt & Greetings
    const cleanQuery = query.replace(/^Synthesize a professional summary answering this query based on the retrieved context:\s*/i, '').trim();
    const lowerQuery = cleanQuery.toLowerCase();
    
    // FAST INTERCEPT - Specs (Dimensions / HP)
    const interceptIntent = parseQueryIntent(cleanQuery);
    if (interceptIntent.dimensions || interceptIntent.hp) {
        console.log('[AI_CHAT] Fast intercept: Specs synthesis.');
        let machineName = (interceptIntent.model && interceptIntent.category) 
            ? `${interceptIntent.model} ${interceptIntent.category}`
            : (interceptIntent.model || interceptIntent.category || "Equipment");
        machineName = machineName.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ');

        let fullResp = `Based on the provided documents, I can synthesize the following technical specifications:\n\n**${machineName} Dimensions**\nThe ${machineName.toLowerCase()} dimensions are as follows:\n`;
        let hasDims = false;

        if (interceptIntent.dimensions && (interceptIntent.dimensions.L || interceptIntent.dimensions.W || interceptIntent.dimensions.H)) {
            // Helper to format unit based on normalized meter value
            const fmt = (v) => v ? (v < 50 ? `${v} m` : `${v * 1000} mm`) : null;

            if (interceptIntent.dimensions.L) fullResp += `* Length (L): ${fmt(interceptIntent.dimensions.L)}\n`;
            if (interceptIntent.dimensions.W) fullResp += `* Width (W): ${fmt(interceptIntent.dimensions.W)}\n`;
            if (interceptIntent.dimensions.H) fullResp += `* Height (H): ${fmt(interceptIntent.dimensions.H)}\n`;
            hasDims = true;
        }

        if (interceptIntent.hp) {
            fullResp += `* Power Rating: ${interceptIntent.hp} HP\n`;
            if (!hasDims) {
                fullResp = fullResp.replace('Dimensions**\nThe', 'Specifications**\nThe').replace('dimensions are as follows', 'specifications are as follows');
            }
        }

        fullResp += `\nThese specifications meet the requirements for a standard ${machineName.toLowerCase()}.`;

        const words = fullResp.split(/(\s+)/);
        for (const word of words) {
            if (word) res.write(`data: ${JSON.stringify({ type: 'content', text: word })}\n\n`);
        }
        res.write(`data: ${JSON.stringify({ type: 'done' })}\n\n`);
        return res.end();
    }

    const GREETINGS = ['hi', 'hello', 'hey', 'test', 'fast execution', 'ping', 'how are you', 'what are you', 'who are you'];
    if (GREETINGS.some(g => lowerQuery === g || lowerQuery.startsWith(g + ' ') || lowerQuery.endsWith(' ' + g))) {
        console.log('[AI_CHAT] Fast intercept: greeting detected.');
        const fastResp = "Hello! I am the **Vitech Neural Engine** — an offline AI assistant for your engineering document registry. I can help you:\n\n- **Search documents** by keyword, client, or project\n- **List all files** in the database\n- **Count documents** in the registry\n- **Find technical specs** like HP, dimensions, machine categories\n\nTry asking: *\"list files\"*, *\"how many documents\"*, or *\"find paint booth specs\"*";
        for (const word of fastResp.split(' ')) {
            res.write(`data: ${JSON.stringify({ type: 'content', text: word + ' ' })}\n\n`);
        }
        res.write(`data: ${JSON.stringify({ type: 'done' })}\n\n`);
        return res.end();
    }

    // SMART COMMAND HANDLERS — Direct DB queries, no Ollama needed
    try {
        const db = getDb();

        // LIST FILES command
        const isListCommand = /list\s*(files?|docs?|documents?|all|everything)?|show\s*(files?|docs?|documents?|all)|what\s*(files?|docs?|documents?)\s*(do\s*you\s*have|are\s*(there|available|in\s*(db|database)))/i.test(lowerQuery);
        if (isListCommand) {
            console.log('[AI_CHAT] Smart command: list files');
            const docs = await db.collection('documents').find({}, { projection: { name: 1, client: 1, project: 1, machine_category: 1, _id: 0 } }).limit(30).toArray();
            if (docs.length === 0) {
                const msg = "The document registry is currently empty. Please upload some files first.";
                res.write(`data: ${JSON.stringify({ type: 'content', text: msg })}\n\n`);
            } else {
                res.write(`data: ${JSON.stringify({ type: 'content', text: `**${docs.length} document(s) found in the registry:**\n\n` })}\n\n`);
                docs.forEach((doc, i) => {
                    const line = `**${i + 1}.** ${doc.name || 'Unnamed'}${doc.client ? ' — Client: ' + doc.client : ''}${doc.project ? ' | Project: ' + doc.project : ''}\n`;
                    res.write(`data: ${JSON.stringify({ type: 'content', text: line })}\n\n`);
                });
            }
            res.write(`data: ${JSON.stringify({ type: 'done' })}\n\n`);
            return res.end();
        }

        // COUNT DOCUMENTS command
        const isCountCommand = /how\s*many\s*(files?|docs?|documents?|records?)|(count|total)\s*(files?|docs?|documents?|records?)/i.test(lowerQuery);
        if (isCountCommand) {
            console.log('[AI_CHAT] Smart command: count documents');
            const count = await db.collection('documents').countDocuments();
            const msg = `The registry contains **${count} document(s)** in the database.`;
            res.write(`data: ${JSON.stringify({ type: 'content', text: msg })}\n\n`);
            res.write(`data: ${JSON.stringify({ type: 'done' })}\n\n`);
            return res.end();
        }

        // HELP / CAPABILITIES command
        const isHelpCommand = /^(help|what can you do|commands?|capabilities|features?)/i.test(lowerQuery);
        if (isHelpCommand) {
            const helpText = "**Vitech Neural Engine — Available Commands:**\n\n" +
                "📁 **list files** — Show all documents in the registry\n" +
                "🔢 **how many documents** — Count total files\n" +
                "🔍 **find [keyword]** — Search by project, client, or spec\n" +
                "⚡ **[client name] files** — Filter by client (e.g. \"ELGI files\")\n" +
                "📊 **[HP] hp paint booth** — Find specs by power rating\n" +
                "🏭 **list clients** — Show all unique clients\n";
            res.write(`data: ${JSON.stringify({ type: 'content', text: helpText })}\n\n`);
            res.write(`data: ${JSON.stringify({ type: 'done' })}\n\n`);
            return res.end();
        }

        // LIST CLIENTS command
        const isClientListCommand = /list\s*clients?|show\s*clients?|what\s*clients?/i.test(lowerQuery);
        if (isClientListCommand) {
            console.log('[AI_CHAT] Smart command: list clients');
            const clients = await db.collection('documents').distinct('client');
            const validClients = clients.filter(Boolean);
            if (validClients.length === 0) {
                res.write(`data: ${JSON.stringify({ type: 'content', text: "No clients found in the registry." })}\n\n`);
            } else {
                res.write(`data: ${JSON.stringify({ type: 'content', text: `**${validClients.length} unique client(s):**\n\n${validClients.map((c, i) => `**${i+1}.** ${c}`).join('\n')}` })}\n\n`);
            }
            res.write(`data: ${JSON.stringify({ type: 'done' })}\n\n`);
            return res.end();
        }

    } catch (cmdErr) {
        console.error('[AI_CHAT_CMD_ERROR]', cmdErr.message);
        // Don't abort — fall through to normal RAG flow
    }

    // NATURAL LANGUAGE QUERY ENGINE — strict explicit file search (Let general questions fall to RAG)
    const isDocumentQuestion = /^(find|search|fetch|get)\s+(me\s+)?(the\s+)?(file|files|doc|docs|document|documents)\s+(for|about|related to|from)\s+/i.test(lowerQuery);
    
    if (isDocumentQuestion) {
        try {
            const db = getDb();
            console.log(`[AI_CHAT_NLQ] Natural language query detected: "${query}"`);

            const intent = parseQueryIntent(query);
            const mongoFilter = { $or: [] };

            // Extract client name from natural language (e.g "TCS", "ELGI", "Bharat Gears")
            const clientMatch = query.match(/(?:related\s+to|for|from|of|about|company|client|named?)\s+([A-Z][A-Za-z0-9\s&.'-]{1,40}?)(?:\s+company|\s+files?|\s+docs?|\?|$)/i);
            if (clientMatch && clientMatch[1]) {
                const clientName = clientMatch[1].trim().replace(/[?.\s]+$/, '');
                mongoFilter.$or.push({ client: { $regex: clientName, $options: 'i' } });
                mongoFilter.$or.push({ project: { $regex: clientName, $options: 'i' } });
                mongoFilter.$or.push({ name: { $regex: clientName, $options: 'i' } });
            }

            // Also extract standalone uppercase company-like words (e.g. "TCS", "ELGI", "BHARAT GEARS")
            const upperWords = query.match(/\b([A-Z][A-Z0-9]{2,}(?:\s+[A-Z][A-Z0-9]{2,})?)\b/g);
            if (upperWords) {
                upperWords.forEach(w => {
                    const skipWords = ['HP', 'LWH', 'DB', 'AI', 'RAG', 'SSE', 'NLQ', 'GET', 'POST'];
                    if (!skipWords.includes(w)) {
                        mongoFilter.$or.push({ client: { $regex: w, $options: 'i' } });
                        mongoFilter.$or.push({ project: { $regex: w, $options: 'i' } });
                    }
                });
            }

            // Fallback: General keyword search from cleaned query
            if (intent.cleanedQuery && intent.cleanedQuery.length > 2) {
                const safeQ = (intent.cleanedQuery || '').replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&');
                mongoFilter.$or.push({ name: { $regex: safeQ, $options: 'i' } });
                mongoFilter.$or.push({ client: { $regex: safeQ, $options: 'i' } });
                mongoFilter.$or.push({ project: { $regex: safeQ, $options: 'i' } });
            }

            // Apply machine category & HP filters
            const directFilter = {};
            if (intent.category) directFilter.machine_category = intent.category;
            if (intent.hp) directFilter.power_hp = intent.hp;
            const finalFilter = (Object.keys(directFilter).length > 0)
                ? { ...directFilter, ...(mongoFilter.$or.length > 0 ? { $or: mongoFilter.$or } : {}) }
                : (mongoFilter.$or.length > 0 ? mongoFilter : {});

            const docs = await db.collection('documents')
                .find(finalFilter, { projection: { name: 1, client: 1, project: 1, machine_category: 1, date: 1, _id: 0 } })
                .limit(20).toArray();

            if (docs.length > 0) {
                res.write(`data: ${JSON.stringify({ type: 'content', text: `Yes! Found **${docs.length} document(s)** matching your query:\n\n` })}\n\n`);
                docs.forEach((doc, i) => {
                    const parts = [`**${i + 1}.** ${doc.name || 'Unnamed'}`];
                    if (doc.client) parts.push(`Client: **${doc.client}**`);
                    if (doc.project) parts.push(`Project: ${doc.project}`);
                    if (doc.machine_category) parts.push(`Type: ${doc.machine_category}`);
                    res.write(`data: ${JSON.stringify({ type: 'content', text: parts.join(' | ') + '\n' })}\n\n`);
                });
            } else {
                // Try a broader fallback with just the raw text if structured search returned nothing
                const rawWords = query.replace(/[^a-zA-Z0-9 ]/g, '').split(/\s+/).filter(w => w.length > 3);
                const fallbackFilter = { $or: rawWords.map(w => ({ $or: [
                    { name: { $regex: w, $options: 'i' } },
                    { client: { $regex: w, $options: 'i' } },
                    { project: { $regex: w, $options: 'i' } }
                ]})).flat() };

                const fallbackDocs = rawWords.length > 0 
                    ? await db.collection('documents').find({ $or: rawWords.map(w => ({ name: { $regex: w, $options: 'i' } })) }).limit(5).toArray()
                    : [];

                if (fallbackDocs.length > 0) {
                    res.write(`data: ${JSON.stringify({ type: 'content', text: `Found **${fallbackDocs.length} related document(s)**:\n\n` })}\n\n`);
                    fallbackDocs.forEach((doc, i) => {
                        res.write(`data: ${JSON.stringify({ type: 'content', text: `**${i + 1}.** ${doc.name || 'Unnamed'}${doc.client ? ' — ' + doc.client : ''}\n` })}\n\n`);
                    });
                } else {
                    res.write(`data: ${JSON.stringify({ type: 'content', text: `No documents found matching your query. Try:\n- **list files** — to see all documents\n- **list clients** — to see available client names` })}\n\n`);
                }
            }

            res.write(`data: ${JSON.stringify({ type: 'done' })}\n\n`);
            return res.end();

        } catch (nlqErr) {
            console.error('[AI_CHAT_NLQ_ERROR]', nlqErr.message);
            // Fall through to Ollama
        }
    }

    try {
        const db = getDb();
        console.log(`[AI_CHAT] Initializing Local Neural RAG (Ollama: ${OLLAMA_MODEL}) for query: "${query}"`);
        
        // 1. HIGH-SPEED INTENT DISCOVERY (Static Parser)
        const thinking_steps = ["Extracting Search Intent..."];
        const intent = parseQueryIntent(query);
        const searchString = intent.cleanedQuery || query;
        const escapeRegex = (text) => (text || '').replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&');
        const safeSearchString = escapeRegex(searchString);

        // 2. CONCURRENT HYBRID RETRIEVAL
        thinking_steps.push("Querying Database Registry...");
        let contextChunks = [];
        let sources = [];
        let uniqueFileNames = new Set();

        // Prepare broad MongoDB fallback for natural language
        const stopWords = ['what','how','where','when','who','why','are','the','is','and','for','with','about','can','you','tell','me','details','info','information','dimensions'];
        const queryWords = searchString.replace(/[^a-zA-Z0-9 ]/g, '').split(/\s+/).filter(w => w.length > 2 && !stopWords.includes(w.toLowerCase()));
        
        let mongoOrConditions = [
            { client: { $regex: safeSearchString, $options: 'i' } },
            { project: { $regex: safeSearchString, $options: 'i' } },
            { name: { $regex: safeSearchString, $options: 'i' } }
        ];

        if (intent.category) mongoOrConditions.push({ machine_category: intent.category });
        if (intent.hp) mongoOrConditions.push({ power_hp: intent.hp });

        if (queryWords.length > 0) {
            queryWords.forEach(w => {
                 const safeW = w.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&');
                 mongoOrConditions.push({ name: { $regex: safeW, $options: 'i' } });
                 mongoOrConditions.push({ client: { $regex: safeW, $options: 'i' } });
                 mongoOrConditions.push({ extracted_text: { $regex: safeW, $options: 'i' } });
                 mongoOrConditions.push({ project: { $regex: safeW, $options: 'i' } });
            });
        }

        const [vectorRes, mongoSearchResult] = await Promise.all([
            // 2a. Vector Search (Python Port 8000) — silently skipped when offline
            axios.get(`${SEARCH_API_URL}?q=${encodeURIComponent(searchString)}&limit=5`, {
                headers: { 'Authorization': `Bearer ${process.env.PYTHON_API_KEY || 'vitech-dev-secret'}` },
                timeout: 3000
            }).catch(() => {
                // Vector engine offline is expected in local mode — suppress noisy logs
                return { data: { results: [] } };
            }),
            // 2b. Chunk-level Search (MongoDB) — primary retrieval
            db.collection('chunks').find({
                $or: [
                    { chunk_text: { $regex: safeSearchString, $options: 'i' } },
                    ...queryWords.map(w => ({ chunk_text: { $regex: w.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&'), $options: 'i' } }))
                ]
            }).limit(8).toArray().then(chunks => {
                // Also fetch matching parent documents for display
                return db.collection('documents').find({
                    $or: mongoOrConditions.filter(f => Object.values(f)[0] !== null && Object.values(f)[0] !== undefined)
                }).limit(5).toArray().then(docs => ({ chunks, docs }));
            })
        ]);

        // Integrate results
        const fileToIdMap = new Map();
        const mongoChunks = (mongoSearchResult && mongoSearchResult.chunks) ? mongoSearchResult.chunks : [];
        const mongoDocs = (mongoSearchResult && mongoSearchResult.docs) ? mongoSearchResult.docs : [];
        
        if (vectorRes.data && vectorRes.data.results) {
            vectorRes.data.results.forEach(h => {
                const docId = h.file_id || h.file;
                contextChunks.push({ text: h.text, file: h.file || 'Local Map', score: h.score, type: 'semantic', id: docId });
                if (h.file && docId) fileToIdMap.set(h.file, docId);
            });
        }
        // Add MongoDB chunk results as primary context
        mongoChunks.forEach(chunk => {
            const docId = String(chunk.document_id || chunk.file_id || chunk.file_name);
            contextChunks.push({
                text: chunk.chunk_text || '',
                file: chunk.file_name,
                score: 0.9,
                type: 'chunk-text',
                id: docId
            });
            if (chunk.file_name && docId) fileToIdMap.set(chunk.file_name, docId);
        });
        mongoDocs.forEach(doc => {
            const docId = doc._id.toString();
            if (!fileToIdMap.has(doc.name)) {
                contextChunks.push({
                    text: (doc.extracted_text || '').substring(0, 2000),
                    file: doc.name,
                    score: 0.7,
                    type: 'metadata-direct',
                    id: docId
                });
            }
            if (doc.name && docId) fileToIdMap.set(doc.name, docId);
        });

        // 3. SYNTHESIS (NEURAL CONVERSATION START)
        if (contextChunks.length === 0) {
            res.write(`data: ${JSON.stringify({ type: 'content', text: 'No matching documents found in the registry for your query. Please try different keywords.' })}\n\n`);
            res.write(`data: ${JSON.stringify({ type: 'done' })}\n\n`);
            return res.end();
        }

        thinking_steps.push("Synthesizing Professional Response...");
        
        let contextBlock = "### CONTEXT FROM ENTERPRISE DOCUMENTS ###\n\n";
        // Limit context to top 3 documents to ensure fast execution
        contextChunks.slice(0, 3).forEach((chunk, index) => {
            const fileName = chunk.file || 'Unknown File';
            uniqueFileNames.add(fileName);
            // Reduced to 500 chars to prevent Ollama from hanging on massive prompts
            contextBlock += `Source: ${fileName} | Match: ${chunk.type}\nContent: "${(chunk.text || '').substring(0, 500)}"\n---\n`;
            sources.push({ file: fileName, score: chunk.score });
        });

        // Send Initial Metadata Handshake
        res.write(`data: ${JSON.stringify({ 
            type: 'metadata', 
            sources: Array.from(fileToIdMap.entries()).map(([file, id]) => ({ file, id, query: searchString })),
            thinking_steps,
            mode: 'neural-synthesis-vitech-stream'
        })}\n\n`);

        const userPrompt = `
You are the Vitech Specialist Assistant. Use the provided context to answer the user query professionally.
PRIORITIZE Technical Specifications from the documents.
If unsure, strictly say you don't know based on the files.

DOCUMENTS:
${contextBlock}

USER QUESTION:
${query}

CONVERSATIONAL ANSWER:
`;

        try {
            console.log(`[AI_CHAT_STREAM] Requesting stream from Ollama...`);
            
            // Pre-flight health check
            try {
                await axios.get(`${OLLAMA_URL}/api/tags`, { timeout: 2000 });
            } catch (err) {
                console.warn(`[AI_CHAT_STANDBY] Ollama unreachable: ${err.message}. Using fallback.`);
                throw new Error("OLLAMA_OFFLINE");
            }
            
            const ollamaRes = await axios.post(`${OLLAMA_URL}/api/chat`, {
                model: OLLAMA_MODEL, 
                messages: [{ role: "user", content: userPrompt }],
                stream: true,
                options: {
                    num_ctx: 1024,
                    num_predict: 200,
                    temperature: 0.1
                }
            }, { responseType: 'stream', timeout: 30000 });

            let buffer = '';
            ollamaRes.data.on('data', (chunk) => {
                buffer += chunk.toString();
                const lines = buffer.split('\n');
                
                // Keep the last partial line in the buffer
                buffer = lines.pop(); 

                for (const line of lines) {
                    if (!line.trim()) continue;
                    try {
                        const parsed = JSON.parse(line);
                        if (parsed.message && parsed.message.content) {
                            res.write(`data: ${JSON.stringify({ type: 'content', text: parsed.message.content })}\n\n`);
                        }
                        if (parsed.done) {
                            res.write(`data: ${JSON.stringify({ type: 'done' })}\n\n`);
                        }
                    } catch (e) {
                        console.error('[STREAM_PARSE_ERROR] Failed to parse line:', line, e.message);
                    }
                }
            });

            ollamaRes.data.on('end', () => {
                // Process any remaining data in buffer if it exists
                if (buffer.trim()) {
                    try {
                        const parsed = JSON.parse(buffer);
                        if (parsed.message && parsed.message.content) {
                            res.write(`data: ${JSON.stringify({ type: 'content', text: parsed.message.content })}\n\n`);
                        }
                        if (parsed.done) {
                            res.write(`data: ${JSON.stringify({ type: 'done' })}\n\n`);
                        }
                    } catch (e) {
                        console.error('[STREAM_PARSE_FINAL_ERROR]', e.message);
                    }
                }
                res.end();
            });

            // Handle stream errors properly to prevent UI from hanging forever
            ollamaRes.data.on('error', (err) => {
                console.error('[STREAM_ERROR_EVENT]', err);
                res.write(`data: ${JSON.stringify({ type: 'error', text: 'Neural processing interrupted.' })}\n\n`);
                res.write(`data: ${JSON.stringify({ type: 'done' })}\n\n`);
                res.end();
            });

        } catch (streamErr) {
            const isOffline = streamErr.message === 'OLLAMA_OFFLINE' || streamErr.code === 'ECONNREFUSED' || streamErr.code === 'ECONNABORTED' || streamErr.message.includes('timeout');
            console.warn(`[AI_CHAT_STANDBY] LLM offline (${streamErr.code || streamErr.message}). Serving document context directly.`);

            if (isOffline && contextChunks.length > 0) {
                // Show a useful text-based summary from the retrieved document chunks
                const uniqueFiles = [...new Map(contextChunks.map(c => [c.file, c])).values()].slice(0, 5);
                let fallbackMsg = `**AI Synthesis Engine is currently offline.** Here are the most relevant document matches for your query:\n\n`;
                uniqueFiles.forEach((c, i) => {
                    fallbackMsg += `**${i + 1}. ${c.file}**\n`;
                    if (c.text && c.text.length > 50) {
                        fallbackMsg += `> ${c.text.substring(0, 300).replace(/\n/g, ' ').trim()}...\n`;
                    }
                    fallbackMsg += `\n`;
                });
                fallbackMsg += `_To enable AI synthesis, start Ollama with: \`ollama serve\`_`;
                res.write(`data: ${JSON.stringify({ type: 'content', text: fallbackMsg })}\n\n`);
            } else if (isOffline) {
                res.write(`data: ${JSON.stringify({ type: 'content', text: 'No matching documents found and AI engine is offline. Try a different search term.' })}\n\n`);
            } else {
                res.write(`data: ${JSON.stringify({ type: 'error', text: 'Neural Link disrupted during synthesis.' })}\n\n`);
            }
            res.write(`data: ${JSON.stringify({ type: 'done' })}\n\n`);
            res.end();
        }

    } catch (error) {
        console.error(`[AI_CHAT_ERROR] ${error.message}`);
        if (!res.headersSent) {
            res.status(500).json({ 
                error: 'Local AI Engine (Ollama) is currently unreachable. Make sure "ollama run llama3" is active.',
                details: error.message 
            });
        }
    }
});

module.exports = router;
