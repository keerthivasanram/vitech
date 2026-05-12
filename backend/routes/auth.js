const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { getDb } = require('../db');
const { protect, adminOnly } = require('../middleware/authMiddleware');
const validate = require('../middleware/validate');
const { z } = require('zod');

const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) throw new Error('FATAL: JWT_SECRET env var is required');

/**
 * POST /api/auth/login
 * Public login route
 */
const loginSchema = z.object({
    username: z.string().min(1).max(100),
    password: z.string().min(1).max(200)
});

router.post('/login', validate(loginSchema), async (req, res) => {
    let { username, password } = req.body;
    if (username) username = username.trim();
    if (password) password = password.trim();

    try {
        const db = getDb();
        const user = await db.collection('users').findOne({ username });

        if (!user) {
            console.log(`[LOGIN_FAILED]: User not found - "${username}"`);
            return res.status(401).json({ success: false, message: 'Invalid credentials' });
        }

        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) {
            console.log(`[LOGIN_FAILED]: Password mismatch for user - "${username}"`);
            return res.status(401).json({ success: false, message: 'Invalid credentials' });
        }

        const token = jwt.sign(
            { id: user._id, username: user.username, role: user.role },
            JWT_SECRET,
            { expiresIn: '24h' }
        );

        res.cookie('authToken', token, {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'strict',
            maxAge: 24 * 60 * 60 * 1000
        });
        res.json({
            success: true,
            token,
            user: {
                id: user._id,
                username: user.username,
                role: user.role
            },
            role: user.role,
            username: user.username
        });
    } catch (err) {
        console.error('[LOGIN_ERROR]:', err);
        res.status(500).json({ success: false, message: 'Neural Link Failure: Login failed' });
    }
});

/**
 * POST /api/auth/create-employee
 * Restricted to Admins only
 */
router.post('/create-employee', protect, adminOnly, async (req, res) => {
    let { username, password } = req.body;
    if (username) username = username.trim();
    if (password) password = password.trim();

    if (!username || !password) {
        return res.status(400).json({ success: false, message: 'Username and password required' });
    }

    try {
        const db = getDb();
        const existingUser = await db.collection('users').findOne({ username });

        if (existingUser) {
            return res.status(400).json({ success: false, message: 'Employee already exists' });
        }

        const hashedPassword = await bcrypt.hash(password, 10);
        const newUser = {
            username,
            password: hashedPassword,
            role: 'employee',
            createdAt: new Date()
        };

        await db.collection('users').insertOne(newUser);
        res.status(201).json({ success: true, message: 'Employee created successfully' });
    } catch (err) {
        console.error('[REGISTRATION_ERROR]:', err);
        res.status(500).json({ success: false, message: 'Failed to create employee' });
    }
});

// Alias /register to /create-employee for backward compatibility
router.post('/register', protect, adminOnly, async (req, res) => {
    res.redirect(307, '/api/auth/create-employee');
});

/**
 * POST /api/auth/logout
 */
router.post('/logout', (_req, res) => {
    res.clearCookie('authToken');
    res.json({ success: true });
});

/**
 * GET /api/auth/users
 * List all users (Admin only)
 */
router.get('/users', protect, adminOnly, async (req, res) => {
    try {
        const db = getDb();
        const users = await db.collection('users')
            .find({}, { projection: { password: 0 } })
            .toArray();
        res.json({ success: true, users });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Failed to fetch users' });
    }
});

/**
 * DELETE /api/auth/users/:id
 * Delete a user (Admin only)
 */
router.delete('/users/:id', protect, adminOnly, async (req, res) => {
    const { id } = req.params;
    const { ObjectId } = require('mongodb');

    if (!id || !/^[a-f\d]{24}$/i.test(id)) {
        return res.status(400).json({ success: false, message: 'Invalid user ID' });
    }

    try {
        const db = getDb();
        const result = await db.collection('users').deleteOne({ _id: new ObjectId(id) });
        if (result.deletedCount === 0) {
            return res.status(404).json({ success: false, message: 'User not found' });
        }
        res.json({ success: true, message: 'User deleted' });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Delete failed' });
    }
});

/**
 * GET /api/auth/me
 * Get current user (Requires token)
 */
router.get('/me', protect, (req, res) => {
    res.json({ success: true, user: req.user });
});

module.exports = router;
