const { initDb, getDb } = require('./db');
const SearchOrchestrator = require('./services/search/SearchOrchestrator');
const { parseQueryIntent } = require('./utils/queryParser');

async function testWildcard() {
    try {
        await initDb();
        const db = getDb();

        const query = '*';
        const intent = parseQueryIntent(query);
        const params = { query: query, limit: 10, offset: 0 };

        console.log('Testing wildcard search...');
        const result = await SearchOrchestrator.executeSearch(params, intent);

        console.log('Search Result Count:', result.results.length);
        if (result.results.length > 0) {
            console.log('SUCCESS: Wildcard search returned results.');
            console.log('First result score:', result.results[0].score);
            const assetCount = result.results.filter(r => r.isAsset).length;
            console.log('Asset Count in results:', assetCount);
        } else {
            console.log('FAILURE: Wildcard search returned NO results.');
        }

        process.exit(0);
    } catch (err) {
        console.error('Test failed:', err);
        process.exit(1);
    }
}

testWildcard();
