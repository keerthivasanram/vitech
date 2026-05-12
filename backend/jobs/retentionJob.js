'use strict';

const { getConfig } = require('../utils/config');

async function runRetention(database) {
    const config = await getConfig();
    const days = parseInt(config.security_data_retention) || 365;
    const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    const [r1, r2] = await Promise.all([
        database.collection('activity_logs').deleteMany({ created_at: { $lt: cutoff } }),
        database.collection('search_logs').deleteMany({ created_at: { $lt: cutoff } })
    ]);

    const total = r1.deletedCount + r2.deletedCount;
    if (total > 0) {
        console.log(`[RETENTION] Purged ${total} log entries older than ${days} days`);
    }
}

module.exports = { runRetention };
