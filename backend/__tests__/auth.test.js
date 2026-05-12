'use strict';

process.env.JWT_SECRET = 'test-secret-min-32-chars-for-jest-suite';
process.env.ADMIN_PASSWORD = 'test-admin-pass';

const express = require('express');
const request = require('supertest');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const cookieParser = require('cookie-parser');

// Mock DB before requiring routes
const mockFindOne = jest.fn();
const mockInsertOne = jest.fn();
jest.mock('../db', () => ({
    getDb: () => ({
        collection: () => ({
            findOne: mockFindOne,
            insertOne: mockInsertOne,
            find: () => ({ toArray: async () => [] }),
            deleteOne: async () => ({})
        })
    }),
    initDb: async () => {}
}));

const authRouter = require('../routes/auth');

function buildApp() {
    const app = express();
    app.use(express.json());
    app.use(cookieParser());
    app.use('/api/auth', authRouter);
    return app;
}

describe('POST /api/auth/login', () => {
    beforeEach(() => jest.clearAllMocks());

    it('returns 401 when user not found', async () => {
        mockFindOne.mockResolvedValue(null);
        const res = await request(buildApp())
            .post('/api/auth/login')
            .send({ username: 'nobody', password: 'pass123' });
        expect(res.status).toBe(401);
        expect(res.body.success).toBe(false);
    });

    it('returns 401 on wrong password', async () => {
        const hashed = await bcrypt.hash('correctpass', 10);
        mockFindOne.mockResolvedValue({ _id: '1', username: 'admin', password: hashed, role: 'admin' });
        const res = await request(buildApp())
            .post('/api/auth/login')
            .send({ username: 'admin', password: 'wrongpass' });
        expect(res.status).toBe(401);
    });

    it('returns token on valid login', async () => {
        const hashed = await bcrypt.hash('secret', 10);
        mockFindOne.mockResolvedValue({ _id: '1', username: 'admin', password: hashed, role: 'admin' });
        const res = await request(buildApp())
            .post('/api/auth/login')
            .send({ username: 'admin', password: 'secret' });
        expect(res.status).toBe(200);
        expect(res.body.success).toBe(true);
        expect(res.body.token).toBeDefined();
    });

    it('returns 400 when body is empty', async () => {
        const res = await request(buildApp())
            .post('/api/auth/login')
            .send({});
        expect(res.status).toBe(400);
    });
});

describe('GET /api/auth/me (protected)', () => {
    it('returns 401 without token', async () => {
        const res = await request(buildApp()).get('/api/auth/me');
        expect(res.status).toBe(401);
    });

    it('returns user info with valid token', async () => {
        const token = jwt.sign({ id: '1', username: 'admin', role: 'admin' }, process.env.JWT_SECRET, { expiresIn: '1h' });
        const res = await request(buildApp())
            .get('/api/auth/me')
            .set('Authorization', `Bearer ${token}`);
        expect(res.status).toBe(200);
        expect(res.body.user.username).toBe('admin');
    });
});

describe('POST /api/auth/create-employee (admin only)', () => {
    it('returns 403 for non-admin token', async () => {
        const token = jwt.sign({ id: '2', username: 'emp', role: 'employee' }, process.env.JWT_SECRET, { expiresIn: '1h' });
        const res = await request(buildApp())
            .post('/api/auth/create-employee')
            .set('Authorization', `Bearer ${token}`)
            .send({ username: 'newuser', password: 'pass' });
        expect(res.status).toBe(403);
    });

    it('returns 201 for admin creating employee', async () => {
        mockFindOne.mockResolvedValue(null); // user doesn't exist
        mockInsertOne.mockResolvedValue({ insertedId: 'new-id' });
        const token = jwt.sign({ id: '1', username: 'admin', role: 'admin' }, process.env.JWT_SECRET, { expiresIn: '1h' });
        const res = await request(buildApp())
            .post('/api/auth/create-employee')
            .set('Authorization', `Bearer ${token}`)
            .send({ username: 'newuser', password: 'pass123' });
        expect(res.status).toBe(201);
        expect(res.body.success).toBe(true);
    });
});
