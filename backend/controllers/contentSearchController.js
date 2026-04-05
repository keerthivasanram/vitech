const { executeSearch } = require('../search/engine');

exports.searchContent = async (req, res) => {
    try {
        const { query, page = 0 } = req.body;
        if (!query) return res.status(400).json({ error: 'Query required' });

        console.log("\n================ SEARCH START ================");
        console.log(`[REQ] Query: "${query}", Page: ${page}`);

        const result = await executeSearch(query, page, 20);

        console.log("================ END =================\n");
        return res.json(result);

    } catch (err) {
        console.error('[SEARCH CATASTROPHIC ERROR]:', err);
        res.status(500).json({ error: 'Search failed natively.' });
    }
};
