const { MongoClient } = require('mongodb');
require('dotenv').config({ override: false });

const uri = process.env.MONGODB_URI || 'mongodb://localhost:27017/technical_search_db';
let client;
let db;

/**
 * Initialize MongoDB connection and indexes.
 */
const initDb = async () => {
    try {
        console.log('[DB] Initializing MongoDB Connection...');
        client = new MongoClient(uri);
        await client.connect();
        db = client.db();
        console.log(`[DB] Connected successfully to [${db.databaseName}]`);

        // Index: System Settings (Key unique)
        await db.collection('system_settings').createIndex({ key: 1 }, { unique: true });

        // Index: Documents (Original ID unique, Name for search)
        await db.collection('documents').createIndex({ original_id: 1 }, { unique: true });
        await db.collection('documents').createIndex({ name: 'text', extracted_text: 'text' });
        await db.collection('documents').createIndex({ client: 1, project: 1 });
        
        // Metadata Indexes for High-Precision Search
        await db.collection('documents').createIndex({ length_mm: 1 });
        await db.collection('documents').createIndex({ width_mm: 1 });
        await db.collection('documents').createIndex({ height_mm: 1 });
        await db.collection('documents').createIndex({ machine_category: 1 });
        await db.collection('documents').createIndex({ technical_model: 1 });

        // Index: Chunks (Document ID, Text search)
        await db.collection('chunks').createIndex({ document_id: 1 });
        await db.collection('chunks').createIndex({ chunk_text: 'text' });

        // Note: Vector Index must often be created via Atlas UI or specific API calls for Atlas Vector Search
        // but we can try to define it here if the environment supports it.
        console.log('[DB] Essential indexes verified/created.');

        // Index: Assets (CAD / IMAGE files — metadata only, no text content)
        await db.collection('assets').createIndex({ fileName: 1 });
        await db.collection('assets').createIndex({ type: 1 });
        await db.collection('assets').createIndex({ 'metadata.client': 1, 'metadata.project': 1 });
        await db.collection('assets').createIndex({ 'metadata.uploadedAt': -1 });

        // Index: Processing Queue
        await db.collection('processing_queue').createIndex({ file_path: 1 });
        await db.collection('processing_queue').createIndex({ status: 1 });

        // Index: Search Logs
        await db.collection('search_logs').createIndex({ created_at: -1 });

        return db;
    } catch (err) {
        console.error('[DB_INIT_ERROR]:', err.message);
        throw err;
    }
};

/**
 * Getter for the database instance.
 */
const getDb = () => {
    if (!db) throw new Error('Database not initialized. Call initDb() first.');
    return db;
};

module.exports = {
    initDb,
    getDb,
    client
};
