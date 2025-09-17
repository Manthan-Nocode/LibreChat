const axios = require('axios');

// Test configuration
const BASE_URL = 'http://localhost:3080';

// Real user data
const realUser = {
  _id: '68a7b61db07fe80391469c47',
  name: 'Manthan Tiwari',
  email: 'manthantiwari@zohomail.in',
  role: 'SUPER_ADMIN'
};

// Generate a proper JWT token
const jwt = require('jsonwebtoken');
const JWT_SECRET = '22a310728796886ad8f6333ad8d4e50d9e96036eb2c5d8cf89ae5a2efabe03db';

function generateToken() {
  const payload = {
    iss: 'librechat',
    aud: 'librechat-users',
    sub: realUser._id,
    userId: realUser._id,
    email: realUser.email,
    username: realUser.email.split('@')[0],
    role: realUser.role,
    isAdmin: true,
    isSuperAdmin: true,
    isUniversityAdmin: false,
    tokenType: 'access',
    tokenVersion: '2.0',
    sessionId: null,
    provider: 'local'
  };

  return jwt.sign(payload, JWT_SECRET, {
    algorithm: 'HS512',
    expiresIn: '4h'
  });
}

async function testAuth() {
  console.log('🧪 Simple Authentication Test\n');

  const token = generateToken();
  console.log('🔑 Token generated for:', realUser.email);
  console.log('🔑 Role:', realUser.role);

  const headers = {
    'Authorization': `Bearer ${token}`,
    'Content-Type': 'application/json'
  };

  // Test 1: Simple endpoint (no auth required)
  console.log('\n1. Testing simple endpoint...');
  try {
    const response = await axios.get(`${BASE_URL}/api/university/admin/test-simple`);
    console.log('✅ SUCCESS:', response.status, response.data.message);
  } catch (error) {
    console.log('❌ FAILED:', error.response?.status || 'No response');
  }

  // Test 2: Users endpoint (requires auth)
  console.log('\n2. Testing users endpoint (with auth)...');
  try {
    const response = await axios.get(`${BASE_URL}/api/university/admin/users`, { headers });
    console.log('✅ SUCCESS:', response.status);
    console.log('📊 Data type:', typeof response.data);
    console.log('📊 Keys:', Object.keys(response.data));
  } catch (error) {
    console.log('❌ FAILED:', error.response?.status || 'No response');
    if (error.response?.data) {
      console.log('📄 Error response:', error.response.data);
    }
    if (error.code) {
      console.log('🔧 Error code:', error.code);
    }
  }

  // Test 3: Test without token
  console.log('\n3. Testing without token (should fail)...');
  try {
    const response = await axios.get(`${BASE_URL}/api/university/admin/users`);
    console.log('❌ ERROR: Should have failed but got:', response.status);
  } catch (error) {
    console.log('✅ CORRECTLY FAILED:', error.response?.status || 'No response');
  }

  console.log('\n🏁 Test completed');
}

testAuth().catch(console.error);