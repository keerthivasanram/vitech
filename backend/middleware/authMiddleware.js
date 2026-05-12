const jwt = require('jsonwebtoken');
require('dotenv').config();

const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) throw new Error('FATAL: JWT_SECRET env var is required');

/**
 * Protect middleware: Verifies JWT token and attaches user to request
 */
const protect = (req, res, next) => {
    let token;

    if (req.cookies?.authToken) {
        token = req.cookies.authToken;
    } else if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
        token = req.headers.authorization.split(' ')[1];
    } else if (req.query.token) {
        token = req.query.token;
    }

    if (!token) {
        return res.status(401).json({ error: 'Not authorized, no token provided' });
    }

    try {
        const decoded = jwt.verify(token, JWT_SECRET);
        req.user = decoded;
        next();
    } catch (err) {
        console.error('[AUTH_ERROR]:', err.message);
        res.status(401).json({ error: 'Not authorized, token failed' });
    }
};

/**
 * Role-based middleware: Checks if user has admin role
 */
const adminOnly = (req, res, next) => {
    if (!req.user) {
        return res.status(401).json({ error: 'Authentication required' });
    }

    if (req.user.role === 'admin') {
        next();
    } else {
        console.warn(`[SECURITY_ALERT] Non-admin (${req.user.username}) attempted to access admin route.`);
        res.status(403).json({ error: 'Access denied: Admins only' });
    }
};

module.exports = { protect, adminOnly };
