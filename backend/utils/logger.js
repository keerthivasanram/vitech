'use strict';

/**
 * logger.js
 *
 * Dual-transport activity logger:
 *   1. In-memory ring buffer (fast, available immediately)
 *   2. MongoDB `activity_logs` collection (persistent across restarts)
 *
 * Usage:
 *   const { logActivity, getLogs } = require('./logger');
 *   logActivity('Upload', 'File queued: foo.pdf', 'info');
 */

// ─── In-Memory Buffer ─────────────────────────────────────────────────────────

const MAX_BUFFER = 200;
const buffer = [];

function buildEntry(action, message, type = 'info') {
    return {
        id:        Date.now().toString(36) + '-' + Math.random().toString(36).substr(2, 5),
        action,
        message,
        type,       // 'info' | 'success' | 'warning' | 'error'
        timestamp:  new Date().toISOString()
    };
}

/**
 * Log an activity.
 * Always writes to in-memory buffer.
 * Asynchronously persists to MongoDB when connection is ready.
 *
 * @param {string} action   - Category label (e.g. 'Upload', 'Queue', 'Search')
 * @param {string} message  - Human-readable description
 * @param {string} type     - 'info' | 'success' | 'warning' | 'error'
 */
function logActivity(action, message, type = 'info') {
    const entry = buildEntry(action, message, type);

    // Print to console
    const prefix = type === 'error' ? '[ERROR]' : type === 'success' ? '[OK]' : '[LOG]';
    console.log(`${prefix} [${action}] ${message}`);

    // In-memory ring buffer
    buffer.unshift(entry);
    if (buffer.length > MAX_BUFFER) buffer.pop();

    // Async persist to MongoDB (fire-and-forget)
    persistToDb(entry);
}

/**
 * Return recent log entries from the in-memory buffer.
 * @param {number} limit
 * @returns {object[]}
 */
function getLogs(limit = 100) {
    return buffer.slice(0, limit);
}

// ─── MongoDB Persistence ──────────────────────────────────────────────────────

let _dbReady = false;

// Called once when the DB connection is established (server.js calls this)
function markDbReady() {
    _dbReady = true;
}

async function persistToDb(entry) {
    if (!_dbReady) return; // DB not yet initialised — skip silently
    try {
        const { getDb } = require('../db');
        const db = getDb();
        await db.collection('activity_logs').insertOne({
            ...entry,
            created_at: new Date()
        });
    } catch (e) {
        // Never throw from logger
    }
}

/**
 * Fetch logs from MongoDB (used by the admin panel for persistent history).
 * Falls back to in-memory buffer if DB is unavailable.
 *
 * @param {number} limit
 * @returns {Promise<object[]>}
 */
async function getLogsFromDb(limit = 100) {
    try {
        const { getDb } = require('../db');
        const db = getDb();
        return await db.collection('activity_logs')
            .find({})
            .sort({ created_at: -1 })
            .limit(limit)
            .toArray();
    } catch (e) {
        return getLogs(limit);
    }
}

module.exports = { logActivity, getLogs, getLogsFromDb, markDbReady };
