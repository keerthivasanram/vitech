'use strict';

process.env.JWT_SECRET = 'test-secret-min-32-chars-for-jest-suite';
process.env.ADMIN_PASSWORD = 'test-admin-pass';

const express = require('express');
const request = require('supertest');
const jwt = require('jsonwebtoken');
const cookieParser = require('cookie-parser');
const path = require('path');

jest.mock('../db', () => ({
    getDb: () => ({
        collection: () => ({
            findOne: async () => null,
            insertOne: async () => ({ insertedId: 'mock-id' }),
            find: () => ({ toArray: async () => [] })
        })
    }),
    initDb: async () => {}
}));

jest.mock('../services/queueService', () => ({
    enqueueDocument: async () => ({ jobId: 'mock-job' })
}));

jest.mock('../services/folderScanner', () => ({
    previewFolder: async () => [],
    scanFolder: async () => []
}));

jest.mock('../workers/processWorker', () => ({
    processWorker: { on: () => {} }
}));

jest.mock('../services/uploadStatusService', () => ({
    getUploadStatusSummary: async () => ({}),
    listUploadStatuses: async () => [],
    upsertUploadStatus: async () => {}
}));

jest.mock('../utils/logger', () => ({
    logActivity: async () => {}
}));

const { protect } = require('../middleware/authMiddleware');
const uploadRouter = require('../routes/upload');

function buildApp() {
    const app = express();
    app.use(express.json());
    app.use(cookieParser());
    app.use('/api/upload', protect, uploadRouter);
    return app;
}

function adminToken() {
    return jwt.sign({ id: '1', username: 'admin', role: 'admin' }, process.env.JWT_SECRET, { expiresIn: '1h' });
}

describe('Upload routes', () => {
    it('returns 401 on file upload without token', async () => {
        const res = await request(buildApp())
            .post('/api/upload')
            .attach('file', Buffer.from('%PDF-1.4 test'), 'test.pdf');
        expect(res.status).toBe(401);
    });

    it('returns 401 on GET status without token', async () => {
        const res = await request(buildApp()).get('/api/upload/status');
        expect(res.status).toBe(401);
    });
});
