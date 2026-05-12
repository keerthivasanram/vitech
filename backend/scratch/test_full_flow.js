const { scanFolder } = require('../services/folderScanner');
const { startWorker } = require('../workers/processWorker');
const { initDb, getDb } = require('../db');
const { clearQueueSystem, fileIngestionQueue } = require('../services/queueService');
const path = require('path');

async function testFullFlow() {
    try {
        await initDb();
        const db = getDb();

        console.log('Clearing old state...');
        await db.collection('files').deleteMany({});
        await db.collection('documents').deleteMany({});
        await db.collection('assets').deleteMany({});
        clearQueueSystem();

        startWorker(); // Start the queue processor

        const folderPath = 'D:/user1/Desktop/searchengine/frontend/src/assets';
        console.log(`Scanning: ${folderPath}`);
        const result = await scanFolder(folderPath);
        console.log(`Scan Result: ${result.addedFiles} files enqueued.`);

        // Wait a bit to let the worker process
        let waitTime = 0;
        const maxWait = 15; // wait up to 15 seconds
        while (waitTime < maxWait) {
            const counts = await fileIngestionQueue.getJobCounts();
            console.log(`[${waitTime}s] Queue: waiting=${counts.waiting}, active=${counts.active}, completed=${counts.completed}, failed=${counts.failed}`);
            if (counts.waiting === 0 && counts.active === 0 && (counts.completed + counts.failed) > 0) {
                break;
            }
            await new Promise(r => setTimeout(r, 1000));
            waitTime++;
        }

        console.log('--- Final Statuses ---');
        const statuses = await db.collection('files').aggregate([
            { $group: { _id: { status: "$status", type: "$type" }, count: { $sum: 1 } } }
        ]).toArray();
        console.log(statuses);

    } catch (err) {
        console.error('Error:', err);
    } finally {
        process.exit();
    }
}

testFullFlow();
