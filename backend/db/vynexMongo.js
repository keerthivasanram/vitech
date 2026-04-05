const { MongoClient } = require('mongodb');
require('dotenv').config({ override: false });

const uri = process.env.VYNEX_MONGO_URI || 'mongodb://localhost:27017/vynex_db';
let client;
let db;

/**
 * Initialize the Vynex MongoDB Connection.
 */
async function initVynexMongo() {
    if (db) return db;

    try {
        console.log('[VYNEX_MONGO] Connecting to Vynex Vault...');
        client = new MongoClient(uri);
        await client.connect();
        
        const dbName = uri.split('/').pop().split('?')[0] || 'vynex_db';
        db = client.db(dbName);
        
        console.log(`[VYNEX_MONGO] Connected successfully to [${dbName}]`);
        return db;
    } catch (err) {
        console.error('[VYNEX_MONGO_ERROR]:', err.message);
        // We don't throw here to allow the rest of the server (Postgres) to function
        return null;
    }
}

/**
 * Get the active database instance.
 */
function getVynexDb() {
    return db;
}

/**
 * Close the connection.
 */
async function closeVynexMongo() {
    if (client) {
        await client.close();
        db = null;
        client = null;
    }
}

module.exports = {
    initVynexMongo,
    getVynexDb,
    closeVynexMongo
};
