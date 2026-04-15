const express = require('express');
const router = express.Router();
const { getDb } = require('../db');

/**
 * GET /api/clients
 * Aggregates all unique clients using MongoDB aggregation.
 */
router.get('/', async (req, res) => {
    try {
        const db = getDb();
        const clients = await db.collection('documents').aggregate([
            { $match: { client: { $ne: null, $ne: "" } } },
            { $group: { 
                _id: "$client", 
                docs: { $sum: 1 }, 
                lastActivityDate: { $max: "$date" } 
            } },
            { $sort: { lastActivityDate: -1 } },
            { $project: {
                name: "$_id",
                docs: 1,
                lastActivity: "$lastActivityDate"
            } }
        ]).toArray();
        
        res.json(clients);
    } catch (err) {
        console.error('[CLIENTS_FETCH_ERROR]:', err);
        res.status(500).json({ error: 'Failed to aggregate client data' });
    }
});

/**
 * GET /api/clients/:clientName/documents
 * Fetches all documents for a specific client.
 */
router.get('/:clientName/documents', async (req, res) => {
        const { clientName } = req.params;
        const { fileType } = req.query;
    try {
        const db = getDb();
        const query = { client: clientName };
        
        if (fileType && fileType !== 'All') {
            query.name = new RegExp(`\\.${fileType}$`, 'i');
        }

        const docs = await db.collection('documents')
            .find(query)
            .sort({ date: -1 })
            .toArray();

        const formattedDocs = docs.map(row => ({
            ...row,
            id: row.original_id || row._id.toString(),
            date: row.date ? new Date(row.date).toISOString().split('T')[0] : 'N/A'
        }));

        res.json(formattedDocs);
    } catch (err) {
        console.error('[CLIENT_DOCS_ERROR]:', err);
        res.status(500).json({ error: 'Failed to fetch client documents' });
    }
});

module.exports = router;
