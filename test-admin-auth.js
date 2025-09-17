const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { SystemRoles } = require('librechat-data-provider');

// Configuration from .env
const config = {
  jwtSecret: process.env.JWT_SECRET || '22a310728796886ad8f6333ad8d4e50d9e96036eb2c5d8cf89ae5a2efabe03db',
  jwtAdminSecret: process.env.JWT_ADMIN_SECRET || '1d82205f0a88cb704e0715de398a51be7351d7d4c06b44d17f1fbc90bc76ce89',
  issuer: process.env.JWT_ISSUER || 'librechat',
  audience: process.env.JWT_AUDIENCE || 'librechat-users'
};

// Test user data
const testUser = {
  _id: '68a9a5f975c174d3a3d4c320',
  email: 'elena.rodriguez@extensionlabs.edu',
  username: 'elena.rodriguez',
  role: SystemRoles.ADMIN,
  name: 'Elena Rodriguez'
};

// University admin test user (Elena with updated role)
const universityAdminUser = {
  _id: '68a9a5f975c174d3a3d4c320',
  email: 'elena.rodriguez@extensionlabs.edu',
  username: 'elena.rodriguez',
  role: 'USER',
  isUniversityAdmin: true,
  name: 'Dr. Elena Rodriguez'
};

// Regular user for comparison
const regularUser = {
  _id: 'someotheruserid',
  email: 'user@example.com',
  username: 'regularuser',
  role: SystemRoles.USER,
  name: 'Regular User'
};

/**
 * Generate JWT token using the same format as LibreChat
 */
function generateToken(user, secret = config.jwtSecret) {
  const payload = {
    sub: user._id.toString(),
    iat: Math.floor(Date.now() / 1000),
    iss: config.issuer,
    aud: config.audience,
    userId: user._id.toString(),
    email: user.email,
    username: user.username || user.email.split('@')[0],
    role: user.role || SystemRoles.USER,
    isAdmin: [SystemRoles.ADMIN, SystemRoles.SUPER_ADMIN].includes(user.role),
    isSuperAdmin: user.role === SystemRoles.SUPER_ADMIN,
    isUniversityAdmin: user.isUniversityAdmin || false,
    tokenType: 'access',
    tokenVersion: '2.0',
    sessionId: crypto.randomBytes(16).toString('hex')
  };

  return jwt.sign(payload, secret, {
    algorithm: 'HS512',
    expiresIn: '4h'
  });
}

/**
 * Make API request
 */
async function makeRequest(url, options = {}) {
  const defaultOptions = {
    headers: {
      'Content-Type': 'application/json'
    }
  };

  const fetchOptions = { ...defaultOptions, ...options };

  try {
    const response = await fetch(`http://localhost:3080${url}`, fetchOptions);
    const data = await response.json();
    return {
      status: response.status,
      data
    };
  } catch (error) {
    return {
      status: 0,
      error: error.message
    };
  }
}

/**
 * Run authentication tests
 */
async function runAuthTests() {
  console.log('=== Admin Authentication Tests ===\n');

  // Test 1: Access without token
  console.log('1. Testing access without token...');
  const result1 = await makeRequest('/api/university/admin/users');
  console.log(`Status: ${result1.status}`);
  console.log('Response:', result1.data);
  console.log();

  // Test 2: Access with regular user token
  console.log('2. Testing access with regular user token...');
  const regularToken = generateToken(regularUser);
  const result2 = await makeRequest('/api/university/admin/users', {
    headers: {
      'Authorization': `Bearer ${regularToken}`
    }
  });
  console.log(`Status: ${result2.status}`);
  console.log('Response:', result2.data);
  console.log();

  // Test 3: Access with admin token
  console.log('3. Testing access with admin token...');
  const adminToken = generateToken(testUser);
  const result3 = await makeRequest('/api/university/admin/users', {
    headers: {
      'Authorization': `Bearer ${adminToken}`
    }
  });
  console.log(`Status: ${result3.status}`);
  console.log('Response:', result3.data);
  console.log();

  // Test 4: Access with university admin token
  console.log('4. Testing access with university admin token...');
  const universityAdminToken = generateToken(universityAdminUser);
  const result4 = await makeRequest('/api/university/admin/users', {
    headers: {
      'Authorization': `Bearer ${universityAdminToken}`
    }
  });
  console.log(`Status: ${result4.status}`);
  console.log('Response:', result4.data);
  console.log();

  // Test 5: Simple test endpoint (no auth required)
  console.log('5. Testing simple test endpoint (no auth required)...');
  const result5 = await makeRequest('/api/university/admin/test-simple');
  console.log(`Status: ${result5.status}`);
  console.log('Response:', result5.data);
  console.log();

  // Test 6: University routes test endpoint (no auth required)
  console.log('6. Testing university routes test endpoint...');
  const result6 = await makeRequest('/api/university/test');
  console.log(`Status: ${result6.status}`);
  console.log('Response:', result6.data);
  console.log();

  // Test 7: Invalid token
  console.log('7. Testing with invalid token...');
  const result7 = await makeRequest('/api/university/admin/users', {
    headers: {
      'Authorization': 'Bearer invalid.token.here'
    }
  });
  console.log(`Status: ${result7.status}`);
  console.log('Response:', result7.data);
  console.log();

  console.log('=== Test Summary ===');
  console.log('Tests completed. Check responses above for authentication behavior.');
}

// Run the tests
runAuthTests().catch(console.error);