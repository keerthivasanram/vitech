'use strict';

process.env.JWT_SECRET = 'test-secret-min-32-chars-for-jest-suite';
process.env.ADMIN_PASSWORD = 'test-admin-pass';

const express = require('express');
const request = require('supertest');
const jwt = require('jsonwebtoken');
const cookieParser = require('cookie-parser');

// Mock DB and heavy services
jest.mock('../db', () => ({
    getDb: () => ({
        collection: () => ({
            find: () => ({ limit: () => ({ toArray: async () => [] }) }),
            findOne: async () => null
        })
    }),
    initDb: async () => {}
}));

jest.mock('../services/search/SearchOrchestrator', () => ({
    executeSearch: async () => ({ results: [], total: 0 })
}));

jest.mock('../utils/queryUnderstanding', () => ({
    extractIntent: async () => null
}));

jest.mock('../utils/resultSummarizer', () => ({
    summarizeResults: async () => null
}));

const { protect } = require('../middleware/authMiddleware');
const searchRouter = require('../routes/search');

function buildApp() {
    const app = express();
    app.use(express.json());
    app.use(cookieParser());
    app.use('/api/semantic-search', protect, searchRouter);
    return app;
}

function adminToken() {
    return jwt.sign({ id: '1', username: 'admin', role: 'admin' }, process.env.JWT_SECRET, { expiresIn: '1h' });
}

describe('POST /api/semantic-search', () => {
    it('returns 401 without token', async () => {
        const res = await request(buildApp())
            .post('/api/semantic-search')
            .send({ query: 'paint booth' });
        expect(res.status).toBe(401);
    });

    it('returns 200 with empty results array for empty query (browse mode)', async () => {
        const res = await request(buildApp())
            .post('/api/semantic-search')
            .set('Authorization', `Bearer ${adminToken()}`)
            .send({ query: '' });
        expect(res.status).toBe(200);
        expect(Array.isArray(res.body.results)).toBe(true);
    });

    it('returns 400 when query exceeds 500 chars', async () => {
        const res = await request(buildApp())
            .post('/api/semantic-search')
            .set('Authorization', `Bearer ${adminToken()}`)
            .send({ query: 'a'.repeat(501) });
        expect(res.status).toBe(400);
    });

    it('returns 200 with results array for valid query', async () => {
        const res = await request(buildApp())
            .post('/api/semantic-search')
            .set('Authorization', `Bearer ${adminToken()}`)
            .send({ query: 'paint booth' });
        expect(res.status).toBe(200);
        expect(Array.isArray(res.body.results)).toBe(true);
    });

    it('handles regex special characters without 500 error', async () => {
        const res = await request(buildApp())
            .post('/api/semantic-search')
            .set('Authorization', `Bearer ${adminToken()}`)
            .send({ query: '(.*+?)^${}|[]\\' });
        expect(res.status).toBe(200);
    });
});
