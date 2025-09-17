const axios = require('axios');
const jwt = require('jsonwebtoken');
const config = require('./api/config/index');

// Test configuration
const BASE_URL = 'http://localhost:3080';
const ADMIN_EMAIL = 'elena.rodriguez@extensionlabs.edu';

// Generate test tokens
function generateTestToken(user, secret = config.jwtSecret) {
  const payload = {
    sub: user._id.toString(),
    userId: user._id.toString(),
    email: user.email,
    role: user.role,
    isUniversityAdmin: user.isUniversityAdmin || false,
    tokenType: 'access',
    tokenVersion: '2.0'
  };
  return jwt.sign(payload, secret, { algorithm: 'HS512' });
}

// Test user data
const testUsers = {
  superAdmin: {
    _id: '68a9a5f975c174d3a3d4c320',
    email: ADMIN_EMAIL,
    role: 'SUPER_ADMIN',
    isUniversityAdmin: true
  },
  regularAdmin: {
    _id: '68a9a5f975c174d3a3d4c321',
    email: 'admin@example.com',
    role: 'ADMIN',
    isUniversityAdmin: false
  },
  universityAdmin: {
    _id: '68a9a5f975c174d3a3d4c322',
    email: 'university-admin@example.com',
    role: 'USER',
    isUniversityAdmin: true
  },
  regularUser: {
    _id: '68a9a5f975c174d3a3d4c323',
    email: 'user@example.com',
    role: 'USER',
    isUniversityAdmin: false
  }
};

// Test cases
async function runTests() {
  console.log('🧪 Testing Admin Authentication with UnifiedJWTService\n');

  // Test 1: Super Admin access
  console.log('Test 1: Super Admin Access');
  const superAdminToken = generateTestToken(testUsers.superAdmin);
  try {
    const response = await axios.get(`${BASE_URL}/api/university/admin/test-simple`, {
      headers: {
        'Authorization': `Bearer ${superAdminToken}`
      }
    });
    console.log('✅ Super Admin access granted');
  } catch (error) {
    console.log('❌ Super Admin access failed:', error.response?.data?.message || error.message);
  }

  // Test 2: Regular Admin access
  console.log('\nTest 2: Regular Admin Access');
  const adminToken = generateTestToken(testUsers.regularAdmin);
  try {
    const response = await axios.get(`${BASE_URL}/api/university/admin/test-simple`, {
      headers: {
        'Authorization': `Bearer ${adminToken}`
      }
    });
    console.log('✅ Regular Admin access granted');
  } catch (error) {
    console.log('❌ Regular Admin access failed:', error.response?.data?.message || error.message);
  }

  // Test 3: University Admin access
  console.log('\nTest 3: University Admin Access');
  const universityAdminToken = generateTestToken(testUsers.universityAdmin);
  try {
    const response = await axios.get(`${BASE_URL}/api/university/admin/test-simple`, {
      headers: {
        'Authorization': `Bearer ${universityAdminToken}`
      }
    });
    console.log('✅ University Admin access granted');
  } catch (error) {
    console.log('❌ University Admin access failed:', error.response?.data?.message || error.message);
  }

  // Test 4: Regular User access (should fail)
  console.log('\nTest 4: Regular User Access (should fail)');
  const userToken = generateTestToken(testUsers.regularUser);
  try {
    const response = await axios.get(`${BASE_URL}/api/university/admin/test-simple`, {
      headers: {
        'Authorization': `Bearer ${userToken}`
      }
    });
    console.log('❌ ERROR: Regular User access granted (should have failed)');
  } catch (error) {
    console.log('✅ Regular User access correctly denied');
  }

  // Test 5: No token (should fail)
  console.log('\nTest 5: No Token (should fail)');
  try {
    const response = await axios.get(`${BASE_URL}/api/university/admin/test-simple`);
    console.log('❌ ERROR: Access without token granted (should have failed)');
  } catch (error) {
    console.log('✅ Access without token correctly denied');
  }

  // Test 6: Invalid token (should fail)
  console.log('\nTest 6: Invalid Token (should fail)');
  try {
    const response = await axios.get(`${BASE_URL}/api/university/admin/test-simple`, {
      headers: {
        'Authorization': 'Bearer invalid.token.here'
      }
    });
    console.log('❌ ERROR: Access with invalid token granted (should have failed)');
  } catch (error) {
    console.log('✅ Access with invalid token correctly denied');
  }

  console.log('\n🏁 Admin Authentication Tests Complete');
}

// Run the tests
runTests().catch(console.error);