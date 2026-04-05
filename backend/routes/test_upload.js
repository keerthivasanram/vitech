const express = require('express');
const request = require('supertest');
const router = require('./upload'); // Use require

const app = express();
app.use(express.json());
app.use('/api/upload', router);

async function testFrontendUpload() {
    const Buffer = require('buffer').Buffer;
    
    try {
        const response = await request(app)
            .post('/api/upload')
            .field('clientName', 'GLOBAL DYNAMICS')
            .field('projectName', 'PROJECT X')
            .field('department', 'Engineering')
            .field('author', 'System Admin')
            .field('docType', 'Technical Document')
            .field('confidentiality', 'Internal')
            .field('tags', 'tag1, tag2')
            .field('quotationNumber', '1234')
            .field('processForAI', 'true')
            .field('autoMetadata', 'false')
            .field('generateSummary', 'true')
            .field('ocrOption', 'false')
            .attach('files', Buffer.from('test text'), { filename: 'test1.txt', contentType: 'text/plain' })
            .attach('files', Buffer.from('test text 2'), { filename: 'test2.txt', contentType: 'text/plain' });

        console.log('Status:', response.status);
        console.log('Response:', response.text.substring(0, 500));
    } catch (err) {
        console.error('Crash:', err);
    }
}

testFrontendUpload();
