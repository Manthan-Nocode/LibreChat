const axios = require('axios');
const jwt = require('jsonwebtoken');

// Test configuration
const BASE_URL = 'http://localhost:3080';
const JWT_SECRET = '22a310728796886ad8f6333ad8d4e50d9e96036eb2c5d8cf89ae5a2efabe03db'; // From .env file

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

// Generate test token for real user with proper JWT claims
function generateRealUserToken() {
  const payload = {
    // Standard JWT claims
    iss: 'librechat',
    aud: 'librechat-users',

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
    sessionId: null,
    provider: realUser.provider
  };
  return jwt.sign(payload, JWT_SECRET, { algorithm: 'HS512', expiresIn: '4h' });
}

// Test cases for real user
async function runRealUserTests() {
  console.log('🧪 Testing Admin Authentication with Real User (Manthan Tiwari)\n');

  const token = generateRealUserToken();
  console.log('📋 Generated token for user:', realUser.email);
  console.log('📋 User role:', realUser.role);
  console.log('📋 Token preview:', token.substring(0, 50) + '...\n');

  const headers = {
    'Authorization': `Bearer ${token}`,
    'Content-Type': 'application/json'
  };

  // Test 1: Access admin users endpoint
  console.log('Test 1: Access /api/university/admin/users');
  try {
    const response = await axios.get(`${BASE_URL}/api/university/admin/users`, { headers });
    console.log('✅ SUCCESS - Status:', response.status);
    console.log('📊 Response type:', typeof response.data);
    console.log('📊 Data keys:', Object.keys(response.data));
    if (response.data.users) {
      console.log('📊 Found users:', response.data.users.length);
    }
  } catch (error) {
    console.log('❌ FAILED - Status:', error.response?.status);
    console.log('   Error:', error.response?.data?.message || error.message);
    console.log('   Full error:', JSON.stringify(error.response?.data, null, 2));
  }

  // Test 2: Access admin overview endpoint
  console.log('\nTest 2: Access /api/university/admin/overview');
  try {
    const response = await axios.get(`${BASE_URL}/api/university/admin/overview`, { headers });
    console.log('✅ SUCCESS - Status:', response.status);
    console.log('📊 Response data keys:', Object.keys(response.data));
  } catch (error) {
    console.log('❌ FAILED - Status:', error.response?.status);
    console.log('   Error:', error.response?.data?.message || error.message);
  }

  // Test 3: Access admin budgets endpoint
  console.log('\nTest 3: Access /api/university/admin/budgets');
  try {
    const response = await axios.get(`${BASE_URL}/api/university/admin/budgets`, { headers });
    console.log('✅ SUCCESS - Status:', response.status);
    console.log('📊 Response data keys:', Object.keys(response.data));
  } catch (error) {
    console.log('❌ FAILED - Status:', error.response?.status);
    console.log('   Error:', error.response?.data?.message || error.message);
  }

  // Test 4: Access university admin permissions endpoint
  console.log('\nTest 4: Access /api/university/admin/permissions');
  try {
    const response = await axios.get(`${BASE_URL}/api/university/admin/permissions`, { headers });
    console.log('✅ SUCCESS - Status:', response.status);
    console.log('📊 Response data keys:', Object.keys(response.data));
  } catch (error) {
    console.log('❌ FAILED - Status:', error.response?.status);
    console.log('   Error:', error.response?.data?.message || error.message);
  }

  // Test 5: Create new user (admin action)
  console.log('\nTest 5: Create new user (POST /api/university/admin/users)');
  const newUser = {
    name: 'Test User',
    email: 'test@example.com',
    role: 'USER',
    isUniversityAdmin: false
  };
  try {
    const response = await axios.post(`${BASE_URL}/api/university/admin/users`, newUser, { headers });
    console.log('✅ SUCCESS - Status:', response.status);
    console.log('📊 Created user ID:', response.data.user?._id);
  } catch (error) {
    console.log('❌ FAILED - Status:', error.response?.status);
    console.log('   Error:', error.response?.data?.message || error.message);
  }

  // Test 6: Test simple endpoint without auth
  console.log('\nTest 6: Access simple endpoint (no auth required)');
  try {
    const response = await axios.get(`${BASE_URL}/api/university/admin/test-simple`);
    console.log('✅ SUCCESS - Status:', response.status);
    console.log('📊 Message:', response.data.message);
  } catch (error) {
    console.log('❌ FAILED - Status:', error.response?.status);
    console.log('   Error:', error.response?.data?.message || error.message);
  }

  // Test 7: Access without token (should fail)
  console.log('\nTest 7: Access protected endpoint without token (should fail)');
  try {
    const response = await axios.get(`${BASE_URL}/api/university/admin/users`);
    console.log('❌ ERROR: Access granted without token! - Status:', response.status);
  } catch (error) {
    console.log('✅ CORRECTLY DENIED - Status:', error.response?.status);
    console.log('   Error message:', error.response?.data?.message);
  }

  console.log('\n🏁 Real User Authentication Tests Complete');
}

// Run the tests
runRealUserTests().catch(console.error);