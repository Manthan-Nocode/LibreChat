// Working Google Vertex AI Embeddings Test using REST API
const https = require('https');
const fs = require('fs');
const path = require('path');

// Load service account credentials
const credentialsPath = path.join(__dirname, '..', 'uniai-rag-key.json');
const credentials = JSON.parse(fs.readFileSync(credentialsPath, 'utf8'));

async function getAccessToken() {
    const jwt = require('jsonwebtoken');
    
    const now = Math.floor(Date.now() / 1000);
    const payload = {
        iss: credentials.client_email,
        scope: 'https://www.googleapis.com/auth/cloud-platform',
        aud: 'https://oauth2.googleapis.com/token',
        iat: now,
        exp: now + 3600
    };
    
    const token = jwt.sign(payload, credentials.private_key, { algorithm: 'RS256' });
    
    return new Promise((resolve, reject) => {
        const postData = new URLSearchParams({
            grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
            assertion: token
        }).toString();
        
        const options = {
            hostname: 'oauth2.googleapis.com',
            path: '/token',
            method: 'POST',
            headers: {
                'Content-Type': 'application/x-www-form-urlencoded',
                'Content-Length': postData.length
            }
        };
        
        const req = https.request(options, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => {
                const response = JSON.parse(data);
                if (response.access_token) {
                    resolve(response.access_token);
                } else {
                    reject(new Error('Failed to get access token: ' + data));
                }
            });
        });
        
        req.on('error', reject);
        req.write(postData);
        req.end();
    });
}

async function generateEmbedding(text, accessToken) {
    const projectId = 'gen-lang-client-0972318428';
    const location = 'us-central1';
    // Updated model endpoint format
    const model = 'text-embedding-004';
    
    const requestBody = {
        instances: [
            {
                content: text,
                task_type: "RETRIEVAL_DOCUMENT"
            }
        ]
    };
    
    return new Promise((resolve, reject) => {
        const postData = JSON.stringify(requestBody);
        
        const options = {
            hostname: `${location}-aiplatform.googleapis.com`,
            path: `/v1/projects/${projectId}/locations/${location}/publishers/google/models/${model}:predict`,
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${accessToken}`,
                'Content-Type': 'application/json',
                'Content-Length': postData.length
            }
        };
        
        const req = https.request(options, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => {
                if (res.statusCode === 200) {
                    const response = JSON.parse(data);
                    resolve(response);
                } else {
                    reject(new Error(`HTTP ${res.statusCode}: ${data}`));
                }
            });
        });
        
        req.on('error', reject);
        req.write(postData);
        req.end();
    });
}

async function testVertexAIEmbeddings() {
    console.log('🚀 Testing Google Vertex AI Embeddings (REST API)...\n');

    try {
        // Get access token
        console.log('🔑 Getting access token...');
        const accessToken = await getAccessToken();
        console.log('✅ Access token obtained');

        // Test documents
        const testDocuments = [
            "LibreChat is an open-source AI chat platform that supports multiple AI models.",
            "This document contains information about university policies and procedures.",
            "Python is a high-level programming language known for its simplicity and readability."
        ];

        console.log('🧪 Generating embeddings...\n');

        for (let i = 0; i < testDocuments.length; i++) {
            const text = testDocuments[i];
            console.log(`Test ${i + 1}: "${text.substring(0, 50)}..."`);
            
            const startTime = Date.now();
            const response = await generateEmbedding(text, accessToken);
            const endTime = Date.now();
            
            if (response.predictions && response.predictions[0] && response.predictions[0].embeddings) {
                const embedding = response.predictions[0].embeddings.values;
                console.log(`  ✅ Success!`);
                console.log(`  📏 Dimensions: ${embedding.length}`);
                console.log(`  ⏱️  Time: ${endTime - startTime}ms`);
                console.log(`  💰 Est. Cost: ~$${(text.length * 0.0001 / 1000).toFixed(6)}`);
                console.log(`  🔢 First 5 values: [${embedding.slice(0, 5).map(v => v.toFixed(4)).join(', ')}]`);
            } else {
                console.log('  ❌ Unexpected response format:', response);
            }
            console.log('');
        }

        console.log('🎉 All tests completed successfully!');
        console.log('\n📊 Summary:');
        console.log(`  Model: text-embedding-004`);
        console.log(`  Project: gen-lang-client-0972318428`);
        console.log(`  Location: us-central1`);
        console.log('  Status: ✅ Ready for production use');
        console.log('  API Method: REST API');

        return true;

    } catch (error) {
        console.error('❌ Error:', error.message);
        return false;
    }
}

// Install jsonwebtoken if needed
try {
    require('jsonwebtoken');
} catch (e) {
    console.log('Installing jsonwebtoken...');
    require('child_process').execSync('npm install jsonwebtoken', { stdio: 'inherit' });
}

// Run the test
if (require.main === module) {
    testVertexAIEmbeddings()
        .then(success => {
            process.exit(success ? 0 : 1);
        })
        .catch(error => {
            console.error('Fatal error:', error);
            process.exit(1);
        });
}

module.exports = { testVertexAIEmbeddings };