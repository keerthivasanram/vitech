const { MongoClient, ObjectId } = require('mongodb');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
require('dotenv').config({ path: 'd:/user1/Desktop/searchengine/backend/.env' });

async function verifyAndMigrate() {
    const uri = process.env.MONGODB_URI || 'mongodb://localhost:27017/technical_search_db';
    const client = new MongoClient(uri);
    try {
        await client.connect();
        const db = client.db();
        
        console.log('--- Migration: normalising "user" to "employee" ---');
        const result = await db.collection('users').updateMany(
            { role: 'user' },
            { $set: { role: 'employee' } }
        );
        console.log(`Migrated ${result.modifiedCount} users to "employee" role.`);

        console.log('--- Verification: Checking admin bootstrap ---');
        const admin = await db.collection('users').findOne({ role: 'admin' });
        if (admin) {
            console.log('Admin found:', admin.username);
        } else {
            console.error('CRITICAL: Admin not found. Bootstrap might have failed.');
        }

        console.log('--- Verification: Checking employees ---');
        const employees = await db.collection('users').find({ role: 'employee' }).toArray();
        console.log(`Found ${employees.length} employees.`);
        employees.forEach(e => console.log(`- ${e.username}`));

    } catch (err) {
        console.error(err);
    } finally {
        await client.close();
    }
}

verifyAndMigrate();
