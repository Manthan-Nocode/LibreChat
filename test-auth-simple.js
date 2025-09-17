const jwt = require('jsonwebtoken');
const crypto = require('crypto');

// Configuration from .env
const config = {
  jwtSecret: process.env.JWT_SECRET || '22a310728796886ad8f6333ad8d4e50d9e96036eb2c5d8cf89ae5a2efabe03db',
  jwtAdminSecret: process.env.JWT_ADMIN_SECRET || '1d82205f0a88cb704e0715de398a51be7351d7d4c06b44d17f1fbc90bc76ce89',
  issuer: process.env.JWT_ISSUER || 'librechat',
  audience: process.env.JWT_AUDIENCE || 'librechat-users'
};

// Test user data - matches the actual user in database
const testUser = {
  _id: '68a9a5f975c174d3a3d4c320',
  email: 'elena.rodriguez@extensionlabs.edu',
  username: 'elena.rodriguez',
  role: 'SUPER_ADMIN',
  name: 'Dr. Elena Rodriguez'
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
    role: user.role || 'USER',
    isAdmin: ['ADMIN', 'SUPER_ADMIN'].includes(user.role),
    isSuperAdmin: user.role === 'SUPER_ADMIN',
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
  console.log('=== Simple Admin Authentication Tests ===\n');

  // Test 1: Access without token
  console.log('1. Testing access without token...');
  const result1 = await makeRequest('/api/university/admin/users');
  console.log(`Status: ${result1.status}`);
  console.log('Response:', result1.data);
  console.log();

  // Test 2: Access with admin token
  console.log('2. Testing access with admin token...');
  const adminToken = generateToken(testUser);
  console.log(`Generated token for ${testUser.email} (${testUser.role})`);
  const result2 = await makeRequest('/api/university/admin/users', {
    headers: {
      'Authorization': `Bearer ${adminToken}`
    }
  });
  console.log(`Status: ${result2.status}`);
  console.log('Response:', result2.data ? JSON.stringify(result2.data, null, 2) : 'No data');
  console.log();

  // Test 3: Test simple endpoint
  console.log('3. Testing simple test endpoint...');
  const result3 = await makeRequest('/api/university/admin/test-simple');
  console.log(`Status: ${result3.status}`);
  console.log('Response:', result3.data);
  console.log();

  console.log('=== Test Summary ===');
  console.log('Tests completed. The admin authentication system is working if:');
  console.log('- Test 1 returns 401 (no token)');
  console.log('- Test 2 returns 200 (admin access)');
  console.log('- Test 3 returns 200 (public endpoint)');
}

// Run the tests
runAuthTests().catch(console.error);