const axios = require('axios');
const jwt = require('jsonwebtoken');

// Test configuration
const BASE_URL = 'http://localhost:3080';
const JWT_SECRET = '22a310728796886ad8f6333ad8d4e50d9e96036eb2c5d8cf89ae5a2efabe03db'; // From .env file

// Test user data
const testUsers = {
  superAdmin: {
    _id: '68a9a5f975c174d3a3d4c320',
    email: 'elena.rodriguez@extensionlabs.edu',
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

// Generate test tokens
function generateTestToken(user) {
  const payload = {
    sub: user._id.toString(),
    userId: user._id.toString(),
    email: user.email,
    role: user.role,
    isUniversityAdmin: user.isUniversityAdmin || false,
    tokenType: 'access',
    tokenVersion: '2.0'
  };
  return jwt.sign(payload, JWT_SECRET, { algorithm: 'HS512' });
}

// Test cases
async function runTests() {
  console.log('🧪 Testing Admin Authentication with UnifiedJWTService\n');

  // Test 1: Super Admin access
  console.log('Test 1: Super Admin Access');
  const superAdminToken = generateTestToken(testUsers.superAdmin);
  try {
    const response = await axios.get(`${BASE_URL}/api/university/admin/users`, {
      headers: {
        'Authorization': `Bearer ${superAdminToken}`
      }
    });
    console.log('✅ Super Admin access granted - Status:', response.status);
  } catch (error) {
    console.log('❌ Super Admin access failed:', error.response?.data?.message || error.message);
    console.log('   Status:', error.response?.status);
    console.log('   Response data:', error.response?.data);
  }

  // Test 2: Regular Admin access
  console.log('\nTest 2: Regular Admin Access');
  const adminToken = generateTestToken(testUsers.regularAdmin);
  try {
    const response = await axios.get(`${BASE_URL}/api/university/admin/users`, {
      headers: {
        'Authorization': `Bearer ${adminToken}`
      }
    });
    console.log('✅ Regular Admin access granted - Status:', response.status);
  } catch (error) {
    console.log('❌ Regular Admin access failed:', error.response?.data?.message || error.message);
    console.log('   Status:', error.response?.status);
  }

  // Test 3: University Admin access
  console.log('\nTest 3: University Admin Access');
  const universityAdminToken = generateTestToken(testUsers.universityAdmin);
  try {
    const response = await axios.get(`${BASE_URL}/api/university/admin/users`, {
      headers: {
        'Authorization': `Bearer ${universityAdminToken}`
      }
    });
    console.log('✅ University Admin access granted - Status:', response.status);
  } catch (error) {
    console.log('❌ University Admin access failed:', error.response?.data?.message || error.message);
    console.log('   Status:', error.response?.status);
  }

  // Test 4: Regular User access (should fail)
  console.log('\nTest 4: Regular User Access (should fail)');
  const userToken = generateTestToken(testUsers.regularUser);
  try {
    const response = await axios.get(`${BASE_URL}/api/university/admin/users`, {
      headers: {
        'Authorization': `Bearer ${userToken}`
      }
    });
    console.log('❌ ERROR: Regular User access granted (should have failed) - Status:', response.status);
  } catch (error) {
    console.log('✅ Regular User access correctly denied - Status:', error.response?.status);
    console.log('   Error code:', error.response?.data?.code);
  }

  // Test 5: No token (should fail)
  console.log('\nTest 5: No Token (should fail)');
  try {
    const response = await axios.get(`${BASE_URL}/api/university/admin/users`);
    console.log('❌ ERROR: Access without token granted (should have failed) - Status:', response.status);
  } catch (error) {
    console.log('✅ Access without token correctly denied - Status:', error.response?.status);
  }

  // Test 6: Invalid token (should fail)
  console.log('\nTest 6: Invalid Token (should fail)');
  try {
    const response = await axios.get(`${BASE_URL}/api/university/admin/users`, {
      headers: {
        'Authorization': 'Bearer invalid.token.here'
      }
    });
    console.log('❌ ERROR: Access with invalid token granted (should have failed) - Status:', response.status);
  } catch (error) {
    console.log('✅ Access with invalid token correctly denied - Status:', error.response?.status);
  }

  console.log('\n🏁 Admin Authentication Tests Complete');
}

// Run the tests
runTests().catch(console.error);