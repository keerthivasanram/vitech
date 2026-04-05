// Simple In-Memory Cache with TTL
const cache = new Map();
const TTL_MS = 5 * 60 * 1000; // 5 minutes

/**
 * Get item from cache
 */
function get(key) {
    const item = cache.get(key);
    if (!item) return null;

    if (Date.now() > item.expiry) {
        cache.delete(key);
        return null;
    }
    return item.data;
}

/**
 * Set item in cache
 */
function set(key, data) {
    cache.set(key, {
        data: data,
        expiry: Date.now() + TTL_MS
    });
}

/**
 * Clear expired items periodically (optional cleanup)
 */
setInterval(() => {
    const now = Date.now();
    for (const [key, value] of cache.entries()) {
        if (now > value.expiry) {
            cache.delete(key);
        }
    }
}, TTL_MS);

module.exports = {
    get,
    set
};
