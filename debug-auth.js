const axios = require('axios');
const jwt = require('jsonwebtoken');

// Test configuration
const BASE_URL = 'http://localhost:3080';
const JWT_SECRET = '22a310728796886ad8f6333ad8d4e50d9e96036eb2c5d8cf89ae5a2efabe03db';
const JWT_ISSUER = 'librechat';
const JWT_AUDIENCE = 'librechat-users';

// Real user data from database
const realUser = {
  _id: '68a7b61db07fe80391469c47',
  name: 'Manthan Tiwari',
  email: 'manthantiwari@zohomail.in',
  role: 'SUPER_ADMIN',
  isUniversityAdmin: false,
  isSuperAdmin: true,
  provider: 'local'
};

// Generate test token with proper claims
function generateCorrectToken() {
  const payload = {
    iss: JWT_ISSUER,
    aud: JWT_AUDIENCE,
    sub: realUser._id,
    userId: realUser._id,
    email: realUser.email,
    username: realUser.email.split('@')[0],
    role: realUser.role,
    isAdmin: ['ADMIN', 'SUPER_ADMIN'].includes(realUser.role),
    isSuperAdmin: realUser.role === 'SUPER_ADMIN',
    isUniversityAdmin: realUser.isUniversityAdmin || false,
    tokenType: 'access',
    tokenVersion: '2.0',
    sessionId: null,
    provider: realUser.provider
  };

  return jwt.sign(payload, JWT_SECRET, {
    algorithm: 'HS512',
    expiresIn: '4h'
  });
}

async function testSingleEndpoint(endpoint) {
  const token = generateCorrectToken();
  console.log(`\n🔍 Testing endpoint: ${endpoint}`);
  console.log(`📋 Token preview: ${token.substring(0, 50)}...`);

  try {
    const response = await axios.get(`${BASE_URL}${endpoint}`, {
      headers: {
        'Authorization': `Bearer ${token}`
      },
      timeout: 10000 // 10 second timeout
    });
    console.log(`✅ SUCCESS - Status: ${response.status}`);
    console.log(`📊 Response: ${JSON.stringify(response.data, null, 2).substring(0, 200)}...`);
    return true;
  } catch (error) {
    if (error.code === 'ECONNRESET') {
      console.log(`💥 SERVER CRASHED - Connection reset`);
      return false;
    } else if (error.response) {
      console.log(`❌ FAILED - Status: ${error.response.status}`);
      console.log(`   Error: ${error.response.data?.message || error.message}`);
      return true;
    } else {
      console.log(`❌ ERROR - ${error.message}`);
      return false;
    }
  }
}

async function runDebugTests() {
  console.log('🐛 Debug Authentication Tests\n');

  // Test endpoints one by one to find which one crashes the server
  const endpoints = [
    '/api/university/admin/test-simple',
    '/api/university/admin/users',
    '/api/university/admin/overview',
    '/api/university/admin/budgets',
    '/api/university/admin/permissions'
  ];

  for (const endpoint of endpoints) {
    const success = await testSingleEndpoint(endpoint);
    if (!success) {
      console.log(`\n🛑 Server crashed on endpoint: ${endpoint}`);
      console.log('Please check server logs and restart');
      return;
    }

    // Wait a moment between tests
    await new Promise(resolve => setTimeout(resolve, 1000));
  }

  console.log('\n🎉 All endpoints tested successfully!');
}

runDebugTests().catch(console.error);