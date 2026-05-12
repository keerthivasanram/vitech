const { MongoClient } = require('mongodb');
const bcrypt = require('bcryptjs');
require('dotenv').config({ path: '../.env' });

const uri = process.env.MONGODB_URI || 'mongodb://localhost:27017/technical_search_db';
const ADMIN_USERNAME = 'admin';
const ADMIN_PASSWORD = 'admin123'; // User should change this after first login

async function seed() {
    console.log('[SEED] Connecting to MongoDB...');
    const client = new MongoClient(uri);
    try {
        await client.connect();
        const db = client.db();
        const usersCollection = db.collection('users');

        // Check if admin already exists
        const existingAdmin = await usersCollection.findOne({ role: 'admin' });
        if (existingAdmin) {
            console.log('[SEED] Admin user already exists. Skipping.');
            return;
        }

        console.log('[SEED] Hashing password...');
        const hashedPassword = await bcrypt.hash(ADMIN_PASSWORD, 10);

        const adminUser = {
            username: ADMIN_USERNAME,
            password: hashedPassword,
            role: 'admin',
            createdAt: new Date()
        };

        await usersCollection.insertOne(adminUser);
        console.log('--------------------------------------------------');
        console.log('[SUCCESS] Admin user created successfully!');
        console.log(`Username: ${ADMIN_USERNAME}`);
        console.log(`Password: ${ADMIN_PASSWORD}`);
        console.log('--------------------------------------------------');
        console.log('IMPORTANT: Please log in and change this password immediately.');
    } catch (err) {
        console.error('[SEED_ERROR]:', err);
    } finally {
        await client.close();
    }
}

seed();
