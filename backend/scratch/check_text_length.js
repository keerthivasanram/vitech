const { MongoClient } = require('mongodb');
const uri = 'mongodb://localhost:27017/technical_search_db';
(async () => {
    const client = new MongoClient(uri);
    await client.connect();
    const db = client.db();
    const docs = await db.collection('documents').find({}).toArray();
    console.log('Found ' + docs.length + ' docs');
    docs.forEach(d => {
        const textLen = d.extracted_text ? d.extracted_text.length : 0;
        console.log('- ' + d.name + ': text length=' + textLen);
    });
    await client.close();
})();
