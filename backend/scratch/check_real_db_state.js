const { MongoClient } = require('mongodb');
require('dotenv').config({ path: 'D:/user1/Desktop/searchengine/backend/.env' });

async function checkRealDbState() {
    const uri = process.env.MONGODB_URI || 'mongodb://localhost:27017/technical_search_db';
    const client = new MongoClient(uri);
    try {
        await client.connect();
        const db = client.db();

        const docCount = await db.collection('documents').countDocuments();
        const assetCount = await db.collection('assets').countDocuments();
        const fileCount = await db.collection('files').countDocuments();
        const metadataCount = await db.collection('doc_metadata').countDocuments();

        console.log(`[technical_search_db] Documents (TEXT): ${docCount}`);
        console.log(`[technical_search_db] Assets (CAD/IMAGE): ${assetCount}`);
        console.log(`[technical_search_db] Files (Status): ${fileCount}`);
        console.log(`[technical_search_db] Metadata records: ${metadataCount}`);

        if (docCount > 0) {
            const docs = await db.collection('documents').find({}).limit(5).toArray();
            console.log('\nSample Documents:');
            docs.forEach(d => console.log(` - ${d.name} (${d.status})`));
        }

        if (assetCount > 0) {
            const assets = await db.collection('assets').find({}).limit(5).toArray();
            console.log('\nSample Assets:');
            assets.forEach(a => console.log(` - ${a.fileName} (${a.type})`));
        }

        if (fileCount > 0) {
            const filesAgg = await db.collection('files').aggregate([
                { $group: { _id: { status: "$status", phase: "$phase" }, count: { $sum: 1 } } }
            ]).toArray();
            console.log('\nFile Processing Statuses:');
            filesAgg.forEach(f => console.log(` - ${f._id.status} / ${f._id.phase}: ${f.count}`));
            
            const failedFiles = await db.collection('files').find({ status: 'failed' }).limit(5).toArray();
            if (failedFiles.length > 0) {
                console.log('\nSample Failed Files:');
                failedFiles.forEach(f => console.log(` - ${f.name}: ${f.error}`));
            }
        }

    } catch (err) {
        console.error("Error:", err.message);
    } finally {
        await client.close();
    }
}

checkRealDbState();
