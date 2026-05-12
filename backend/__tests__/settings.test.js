'use strict';

process.env.JWT_SECRET = 'test-secret-min-32-chars-for-jest-suite';
process.env.ADMIN_PASSWORD = 'test-admin-pass';

const express = require('express');
const request = require('supertest');
const jwt = require('jsonwebtoken');
const cookieParser = require('cookie-parser');

let mockBulkWriteCalled = false;

jest.mock('../db', () => ({
    getDb: () => ({
        collection: () => ({
            find: () => ({ toArray: async () => [] }),
            findOne: async () => null,
            updateOne: async () => ({}),
            bulkWrite: async () => { mockBulkWriteCalled = true; return {}; },
            countDocuments: async () => 0
        }),
        command: async () => ({}),
        admin: () => ({ command: async () => ({}) })
    }),
    initDb: async () => {}
}));

jest.mock('../utils/config', () => ({
    getConfig: async () => ({}),
    invalidateConfig: () => {}
}));

const { protect, adminOnly } = require('../middleware/authMiddleware');
const settingsRouter = require('../routes/settings');

function buildApp() {
    const app = express();
    app.use(express.json());
    app.use(cookieParser());
    app.use('/api/settings', protect, adminOnly, settingsRouter);
    return app;
}

function adminToken() {
    return jwt.sign({ id: '1', username: 'admin', role: 'admin' }, process.env.JWT_SECRET, { expiresIn: '1h' });
}

function employeeToken() {
    return jwt.sign({ id: '2', username: 'emp', role: 'employee' }, process.env.JWT_SECRET, { expiresIn: '1h' });
}

describe('GET /api/settings', () => {
    it('returns 401 without token', async () => {
        const res = await request(buildApp()).get('/api/settings');
        expect(res.status).toBe(401);
    });

    it('returns 403 for non-admin', async () => {
        const res = await request(buildApp())
            .get('/api/settings')
            .set('Authorization', `Bearer ${employeeToken()}`);
        expect(res.status).toBe(403);
    });

    it('returns settings object for admin', async () => {
        const res = await request(buildApp())
            .get('/api/settings')
            .set('Authorization', `Bearer ${adminToken()}`);
        expect(res.status).toBe(200);
        expect(res.body).toBeDefined();
    });
});

describe('POST /api/settings', () => {
    it('saves settings and returns success', async () => {
        const res = await request(buildApp())
            .post('/api/settings')
            .set('Authorization', `Bearer ${adminToken()}`)
            .send({ settings: { search_top_k: '10', ai_temperature: '0.5' } });
        expect(res.status).toBe(200);
        expect(mockBulkWriteCalled).toBe(true);
    });
});
