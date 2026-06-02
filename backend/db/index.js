const { MongoClient } = require('mongodb');
const bcrypt = require('bcryptjs');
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

        // Index: Chunks (Document ID, Text search on search_blob + chunk_text)
        await db.collection('chunks').createIndex({ document_id: 1 });
        // Unique constraint: prevents duplicate chunk inserts when the same file is re-uploaded
        // or when two workers race on the same document. Duplicate-key error (11000) is then
        // caught and ignored cleanly in fileProcessor.js insertMany({ ordered: false }).
        try {
            await db.collection('chunks').createIndex(
                { document_id: 1, chunk_index: 1 },
                { unique: true, name: 'chunks_doc_idx_unique', background: true }
            );
        } catch (e) {
            // If duplicate data already exists, dedupe first then retry on next startup.
            if (e.code === 11000 || e.codeName === 'DuplicateKey') {
                console.warn('[DB] Cannot create unique chunks index — duplicate (document_id, chunk_index) pairs exist. Run dedupe script.');
            } else if (e.code !== 85) { // 85 = IndexAlreadyExists
                console.warn('[DB] chunks unique index error:', e.message);
            }
        }
        try {
            await db.collection('chunks').createIndex(
                { search_blob: 'text', chunk_text: 'text' },
                { name: 'chunks_text_search' }
            );
        } catch (e) {
            // If old single-field text index exists, drop it and create the compound one
            if (e.code === 85 || e.codeName === 'IndexOptionsConflict') {
                try { await db.collection('chunks').dropIndex('chunk_text_text'); } catch {}
                await db.collection('chunks').createIndex(
                    { search_blob: 'text', chunk_text: 'text' },
                    { name: 'chunks_text_search' }
                );
            }
        }

        // Note: Vector Index must often be created via Atlas UI or specific API calls for Atlas Vector Search
        // but we can try to define it here if the environment supports it.
        console.log('[DB] Essential indexes verified/created.');

        await db.collection('chunks').createIndex({ user_keywords: 1 });
        await db.collection('chunks').createIndex({ file_name: 1 });

        // Filter indexes on chunks — prevents full-collection regex scan at 10k+ files
        await db.collection('chunks').createIndex({ 'metadata.company': 1 }, { background: true });
        await db.collection('chunks').createIndex({ 'metadata.project_no': 1 }, { background: true });
        await db.collection('chunks').createIndex({ 'metadata.doc_type': 1 }, { background: true });
        await db.collection('chunks').createIndex({ hasDimensions: 1, 'metadata.company': 1 }, { background: true });
        await db.collection('chunks').createIndex({ 'metadata.company': 1, document_id: 1 }, { background: true });
        await db.collection('chunks').createIndex(
            { 'structured_rows.label': 1, 'structured_rows.value': 1 },
            { sparse: true, name: 'chunks_structured_rows', background: true }
        );

        // Phase 2: dim_index sparse indexes — one per role for fast range queries.
        // Sparse so chunks without dim data don't bloat the index. Used by the new
        // dimension-aware retrieval layer for queries like {'dim_index.height_mm': {$gte, $lte}}.
        const DIM_ROLES = ['length', 'width', 'height', 'depth', 'diameter', 'thickness', 'radius'];
        for (const role of DIM_ROLES) {
            await db.collection('chunks').createIndex(
                { [`dim_index.${role}_mm`]: 1 },
                { sparse: true, background: true, name: `chunks_dim_${role}` }
            );
        }
        // Compound index: role + value — supports $elemMatch on dimensions[]
        await db.collection('chunks').createIndex(
            { 'dimensions.role': 1, 'dimensions.value_mm': 1 },
            { sparse: true, background: true, name: 'chunks_dimensions_role_value' }
        );

        // Index: Assets (CAD / IMAGE files — metadata only, no text content)
        await db.collection('assets').createIndex({ fileName: 1 });
        await db.collection('assets').createIndex({ type: 1 });
        await db.collection('assets').createIndex({ 'metadata.client': 1, 'metadata.project': 1 });
        await db.collection('assets').createIndex({ 'metadata.uploadedAt': -1 });
        await db.collection('assets').createIndex({ 'metadata.keywords': 1 });
        await db.collection('assets').createIndex({ search_blob: 'text' });

        // Index: Processing Queue (legacy — kept for in-flight jobs compatibility)
        await db.collection('processing_queue').createIndex({ file_path: 1 });
        await db.collection('processing_queue').createIndex({ status: 1 });
        await db.collection('processing_queue').createIndex({ fileId: 1 });
        await db.collection('processing_queue').createIndex({ updated_at: -1 });

        // Index: Files Collection (unified schema — replaces processing_queue as source of truth)
        await db.collection('files').createIndex({ id: 1 }, { unique: true });
        await db.collection('files').createIndex({ status: 1 });
        await db.collection('files').createIndex({ client: 1, project: 1 });
        await db.collection('files').createIndex({ updated_at: -1 });
        await db.collection('files').createIndex({ created_at: -1 });
        await db.collection('files').createIndex({ type: 1 });
        await db.collection('files').createIndex({ batchId: 1 }); // batch-summary aggregation

        // Index: Activity Logs (persistent logger) — TTL auto-purges entries older than 90 days
        await db.collection('activity_logs').createIndex({ created_at: -1 });
        await db.collection('activity_logs').createIndex({ action: 1 });
        await db.collection('activity_logs').createIndex(
            { created_at: 1 },
            { expireAfterSeconds: 90 * 24 * 60 * 60, name: 'activity_logs_ttl' }
        );

        // Index: Search Logs
        await db.collection('search_logs').createIndex({ created_at: -1 });

        // Index: Search Clicks (learning-to-rank signal — query→doc click events)
        await db.collection('search_clicks').createIndex({ query: 1, docId: 1 });
        await db.collection('search_clicks').createIndex({ created_at: -1 });

        // Index: Users
        await db.collection('users').createIndex({ username: 1 }, { unique: true });

        // Index: Doc Metadata (Advanced Search Fields)
        await db.collection('doc_metadata').createIndex({ originalId: 1 }, { unique: true });
        await db.collection('doc_metadata').createIndex({ clientName: 1 });
        await db.collection('doc_metadata').createIndex({ year: 1 });
        await db.collection('doc_metadata').createIndex({ productName: 1 });
        await db.collection('doc_metadata').createIndex({ keywords: 1 });
        await db.collection('doc_metadata').createIndex({ updatedAt: -1 });

        // Index: Folders (nested-folder tree per client+project; ancestors materialised path)
        await db.collection('folders').createIndex({ client: 1, project: 1, parent_id: 1 });
        await db.collection('folders').createIndex({ ancestors: 1 });
        try {
            await db.collection('folders').createIndex(
                { client: 1, project: 1, parent_id: 1, name: 1 },
                { unique: true, name: 'folders_sibling_unique' }
            );
        } catch (e) {
            if (e.code !== 85 && e.code !== 11000) console.warn('[DB] folders unique index:', e.message);
        }

        // folder_id sparse indexes on file-bearing collections (file lives at project root when missing)
        await db.collection('documents').createIndex({ folder_id: 1 }, { sparse: true, background: true });
        await db.collection('assets').createIndex({ folder_id: 1 }, { sparse: true, background: true });
        await db.collection('files').createIndex({ folder_id: 1 }, { sparse: true, background: true });
        await db.collection('doc_metadata').createIndex({ folder_id: 1 }, { sparse: true, background: true });

        // Bootstrap Admin
        await bootstrapAdmin(db);

        return db;
    } catch (err) {
        console.error('[DB_INIT_ERROR]:', err.message);
        throw err;
    }
};

/**
 * Bootstrap the initial admin user if none exists.
 */
const bootstrapAdmin = async (database) => {
    try {
        const adminExists = await database.collection('users').findOne({ role: 'admin' });
        if (adminExists) {
            console.log('[BOOTSTRAP] Admin user already exists.');
            return;
        }

        const password = process.env.ADMIN_PASSWORD;
        if (!password) {
            console.error('[BOOTSTRAP_ERROR] ADMIN_PASSWORD not set in .env');
            return;
        }

        const hashedPassword = await bcrypt.hash(password, 10);
        await database.collection('users').insertOne({
            username: 'admin',
            password: hashedPassword,
            role: 'admin',
            createdAt: new Date()
        });
        console.log('[BOOTSTRAP] Admin user created successfully.');
    } catch (err) {
        console.error('[BOOTSTRAP_ERROR]:', err.message);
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
