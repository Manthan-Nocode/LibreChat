const axios = require('axios');
const jwt = require('jsonwebtoken');

// Test configuration
const BASE_URL = 'http://localhost:3080';
const JWT_SECRET = '22a310728796886ad8f6333ad8d4e50d9e96036eb2c5d8cf89ae5a2efabe03db';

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

// Generate test token for real user
function generateRealUserToken() {
  const payload = {
    iss: 'librechat',
    aud: 'librechat-users',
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
  return jwt.sign(payload, JWT_SECRET, { algorithm: 'HS512', expiresIn: '4h' });
}

// Test corrected endpoints
async function runCorrectedTests() {
  console.log('🧪 Testing Corrected Admin Authentication Endpoints\n');

  const token = generateRealUserToken();
  console.log('📋 Generated token for user:', realUser.email);
  console.log('📋 User role:', realUser.role);
  console.log('📋 Token preview:', token.substring(0, 50) + '...\n');

  const headers = {
    'Authorization': `Bearer ${token}`,
    'Content-Type': 'application/json'
  };

  // Test 1: Get all users
  console.log('Test 1: GET /api/university/admin/users');
  try {
    const response = await axios.get(`${BASE_URL}/api/university/admin/users`, { headers });
    console.log('✅ SUCCESS - Status:', response.status);
    console.log('📊 Users found:', response.data.data.users.length);
    console.log('📊 Sample users:');
    response.data.data.users.slice(0, 3).forEach(user => {
      console.log(`   - ${user.name} (${user.email}): ${user.role}`);
    });
  } catch (error) {
    console.log('❌ FAILED - Status:', error.response?.status);
    console.log('   Error:', error.response?.data?.message || error.message);
  }

  // Test 2: Get budget overview
  console.log('\nTest 2: GET /api/university/admin/budget/overview');
  try {
    const response = await axios.get(`${BASE_URL}/api/university/admin/budget/overview`, { headers });
    console.log('✅ SUCCESS - Status:', response.status);
    console.log('📊 Total Budget:', response.data.data.totalBudget);
    console.log('📊 Total Spent:', response.data.data.totalSpent);
    console.log('📊 Departments:', response.data.data.departments.length);
  } catch (error) {
    console.log('❌ FAILED - Status:', error.response?.status);
    console.log('   Error:', error.response?.data?.message || error.message);
  }

  // Test 3: Get compliance status
  console.log('\nTest 3: GET /api/university/admin/compliance/status');
  try {
    const response = await axios.get(`${BASE_URL}/api/university/admin/compliance/status`, { headers });
    console.log('✅ SUCCESS - Status:', response.status);
    console.log('📊 Overall Compliance:', response.data.data.overallCompliance + '%');
    console.log('📊 Departments:', response.data.data.departments.length);
  } catch (error) {
    console.log('❌ FAILED - Status:', error.response?.status);
    console.log('   Error:', error.response?.data?.message || error.message);
  }

  // Test 4: Create new user (with required password)
  console.log('\nTest 4: Create new user (with password)');
  const newUser = {
    name: 'Test User',
    email: 'testuser@example.com',
    password: 'securepassword123',
    role: 'USER',
    department: 'Computer Science',
    status: 'active',
    position: 'Student'
  };
  try {
    const response = await axios.post(`${BASE_URL}/api/university/admin/users`, newUser, { headers });
    console.log('✅ SUCCESS - Status:', response.status);
    console.log('📊 Created user ID:', response.data.data.user._id);
    console.log('📊 User name:', response.data.data.user.name);
  } catch (error) {
    console.log('❌ FAILED - Status:', error.response?.status);
    console.log('   Error:', error.response?.data?.message || error.message);
    if (error.response?.data?.error) {
      console.log('   Details:', error.response.data.error);
    }
  }

  // Test 5: Get single user
  console.log('\nTest 5: GET /api/university/admin/users/:id');
  try {
    const response = await axios.get(`${BASE_URL}/api/university/admin/users/${realUser._id}`, { headers });
    console.log('✅ SUCCESS - Status:', response.status);
    console.log('📊 User found:', response.data.data.user.name);
    console.log('📊 User role:', response.data.data.user.role);
  } catch (error) {
    console.log('❌ FAILED - Status:', error.response?.status);
    console.log('   Error:', error.response?.data?.message || error.message);
  }

  // Test 6: Test without authentication
  console.log('\nTest 6: Access protected endpoint without token');
  try {
    const response = await axios.get(`${BASE_URL}/api/university/admin/users`);
    console.log('❌ ERROR: Should have failed but got:', response.status);
  } catch (error) {
    console.log('✅ CORRECTLY DENIED - Status:', error.response?.status);
    console.log('   Error:', error.response?.data?.message);
  }

  console.log('\n🏁 Corrected Authentication Tests Complete');
}

// Run the tests
runCorrectedTests().catch(console.error);