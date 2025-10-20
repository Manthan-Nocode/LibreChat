/**
 * Quick Test: Verify Google Cloud Billing is Active
 */

require('dotenv').config();

const PROJECT_ID = process.env.GOOGLE_PROJECT_ID;
const LOCATION = process.env.GOOGLE_LOCATION || 'us-central1';
const SERVICE_ACCOUNT_KEY = process.env.GOOGLE_SERVICE_ACCOUNT_KEY;

const jwt = require('jsonwebtoken');
const https = require('https');

function generateGoogleAuthToken() {
  const serviceAccount = JSON.parse(SERVICE_ACCOUNT_KEY);
  const now = Math.floor(Date.now() / 1000);
  const payload = {
    iss: serviceAccount.client_email,
    aud: 'https://oauth2.googleapis.com/token',
    scope: 'https://www.googleapis.com/auth/cloud-platform',
    iat: now,
    exp: now + 3600
  };
  return jwt.sign(payload, serviceAccount.private_key, { algorithm: 'RS256' });
}

async function getAccessToken() {
  const jwtToken = generateGoogleAuthToken();
  
  return new Promise((resolve, reject) => {
    const postData = `grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=${jwtToken}`;
    
    const options = {
      hostname: 'oauth2.googleapis.com',
      port: 443,
      path: '/token',
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Content-Length': Buffer.byteLength(postData)
      }
    };
    
    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => data += chunk);
      res.on('end', () => {
        try {
          const response = JSON.parse(data);
          if (response.access_token) {
            resolve(response.access_token);
          } else {
            reject(new Error('No access token received'));
          }
        } catch (error) {
          reject(error);
        }
      });
    });
    
    req.on('error', reject);
    req.write(postData);
    req.end();
  });
}

async function testEmbedding() {
  console.log('\n🧪 Testing Vertex AI with Billing Enabled...\n');
  
  try {
    const accessToken = await getAccessToken();
    console.log('✅ Authentication successful');
    
    const testText = 'This is a test to verify billing is enabled for Vertex AI embeddings.';
    const requestBody = {
      instances: [{ content: testText }]
    };
    
    return new Promise((resolve, reject) => {
      const postData = JSON.stringify(requestBody);
      
      const options = {
        hostname: `${LOCATION}-aiplatform.googleapis.com`,
        port: 443,
        path: `/v1/projects/${PROJECT_ID}/locations/${LOCATION}/publishers/google/models/text-embedding-004:predict`,
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(postData)
        }
      };
      
      console.log('🔄 Calling Vertex AI Embedding API...');
      
      const req = https.request(options, (res) => {
        let data = '';
        res.on('data', (chunk) => data += chunk);
        res.on('end', () => {
          try {
            const response = JSON.parse(data);
            
            if (response.error) {
              console.log('\n❌ BILLING STILL NOT ACTIVE:');
              console.log(JSON.stringify(response.error, null, 2));
              console.log('\n⏳ Please wait 5-10 minutes for billing to propagate.\n');
              process.exit(1);
            }
            
            if (response.predictions && response.predictions.length > 0) {
              const embedding = response.predictions[0].embeddings.values;
              console.log('\n✅ SUCCESS! Billing is active!');
              console.log(`✅ Embedding generated: ${embedding.length} dimensions`);
              console.log('✅ Cost: ~$0.00001 per call');
              console.log('\n🎉 Ready to process documents!\n');
              resolve(embedding);
            } else {
              reject(new Error('Unexpected response format'));
            }
          } catch (error) {
            reject(error);
          }
        });
      });
      
      req.on('error', reject);
      req.write(postData);
      req.end();
    });
    
  } catch (error) {
    console.error('\n❌ Test failed:', error.message);
    process.exit(1);
  }
}

testEmbedding();
