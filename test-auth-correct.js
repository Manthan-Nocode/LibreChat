const axios = require('axios');
const jwt = require('jsonwebtoken');

// Test configuration
const BASE_URL = 'http://localhost:3080';
const JWT_SECRET = '22a310728796886ad8f6333ad8d4e50d9e96036eb2c5d8cf89ae5a2efabe03db'; // From .env file
const JWT_ISSUER = 'librechat'; // From UnifiedJWTService config
const JWT_AUDIENCE = 'librechat-users'; // From UnifiedJWTService config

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
    // Standard JWT claims
    iss: JWT_ISSUER,
    aud: JWT_AUDIENCE,

    // User identity
    sub: realUser._id,
    userId: realUser._id,
    email: realUser.email,
    username: realUser.email.split('@')[0],

    // Role and permissions
    role: realUser.role,
    isAdmin: ['ADMIN', 'SUPER_ADMIN'].includes(realUser.role),
    isSuperAdmin: realUser.role === 'SUPER_ADMIN',
    isUniversityAdmin: realUser.isUniversityAdmin || false,

    // Token metadata
    tokenType: 'access',
    tokenVersion: '2.0',

    // Optional: session info
    sessionId: null,
    provider: realUser.provider
  };

  return jwt.sign(payload, JWT_SECRET, {
    algorithm: 'HS512',
    expiresIn: '4h' // Match default access token expiry
  });
}

// Test cases
async function runCorrectAuthTests() {
  console.log('🧪 Testing Admin Authentication with Correct Token Format\n');

  const token = generateCorrectToken();
  console.log('📋 Generated token for user:', realUser.email);
  console.log('📋 User role:', realUser.role);
  console.log('📋 Token preview:', token.substring(0, 50) + '...');
  console.log('📋 Includes issuer and audience claims\n');

  // Test 1: Access admin users endpoint
  console.log('Test 1: Access /api/university/admin/users');
  try {
    const response = await axios.get(`${BASE_URL}/api/university/admin/users`, {
      headers: {
        'Authorization': `Bearer ${token}`
      }
    });
    console.log('✅ SUCCESS - Status:', response.status);
    console.log('📊 Response data keys:', Object.keys(response.data));
    if (response.data.users) {
      console.log('📊 Users count:', response.data.users.length);
    }
  } catch (error) {
    console.log('❌ FAILED - Status:', error.response?.status);
    console.log('   Error:', error.response?.data?.message || error.message);
  }

  // Test 2: Check available endpoints
  console.log('\nTest 2: Check available university endpoints');
  const endpoints = [
    '/api/university/admin/overview',
    '/api/university/admin/budgets',
    '/api/university/admin/permissions',
    '/api/university/usage/stats',
    '/api/university/budget/my-budget'
  ];

  for (const endpoint of endpoints) {
    try {
      const response = await axios.get(`${BASE_URL}${endpoint}`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      console.log(`✅ ${endpoint} - Status: ${response.status}`);
    } catch (error) {
      if (error.response?.status === 404) {
        console.log(`⚠️  ${endpoint} - Not found (404)`);
      } else {
        console.log(`❌ ${endpoint} - Status: ${error.response?.status} - ${error.response?.data?.message || error.message}`);
      }
    }
  }

  console.log('\n🏁 Correct Authentication Tests Complete');
}

// Run the tests
runCorrectAuthTests().catch(console.error);