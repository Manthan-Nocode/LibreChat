/**
 * Generate JWT Tokens for Testing
 * 
 * This script helps you generate valid JWT tokens for testing the pricing tier API
 * Use these tokens in Postman to test different authorization levels
 */

const jwt = require('jsonwebtoken');
const crypto = require('crypto');

// Configuration - Update these values based on your setup
const JWT_SECRET = process.env.JWT_SECRET || 'your-jwt-secret-key-here';
const API_URL = process.env.API_URL || 'http://localhost:3080';

// Test user configurations
const testUsers = {
  superAdmin: {
    id: 'super-admin-test-id',
    email: 'super-admin@test.com',
    role: 'SUPER_ADMIN'
  },
  admin: {
    id: 'admin-test-id', 
    email: 'admin@test.com',
    role: 'ADMIN'
  },
  faculty: {
    id: 'faculty-test-id',
    email: 'faculty@test.com', 
    role: 'FACULTY'
  },
  student: {
    id: 'student-test-id',
    email: 'student@test.com',
    role: 'STUDENT'
  },
  user: {
    id: 'user-test-id',
    email: 'user@test.com',
    role: 'USER'
  }
};

/**
 * Generate a JWT token for a specific user
 */
function generateToken(user, expiresIn = '24h') {
  const payload = {
    id: user.id,
    email: user.email,
    role: user.role,
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + (60 * 60 * 24) // 24 hours default
  };
  
  if (expiresIn === '1h') {
    payload.exp = Math.floor(Date.now() / 1000) + (60 * 60);
  } else if (expiresIn === '7d') {
    payload.exp = Math.floor(Date.now() / 1000) + (60 * 60 * 24 * 7);
  }
  
  return jwt.sign(payload, JWT_SECRET);
}

/**
 * Generate all test tokens
 */
function generateAllTokens() {
  console.log('🚀 Generating JWT Tokens for Pricing Tier API Testing\n');
  console.log('='.repeat(60));
  console.log('API URL:', API_URL);
  console.log('JWT Secret:', JWT_SECRET);
  console.log('='.repeat(60));
  console.log('\n📋 Postman Environment Variables:\n');
  
  const tokens = {};
  
  Object.entries(testUsers).forEach(([key, user]) => {
    const token = generateToken(user);
    tokens[key] = token;
    
    console.log(`${key.toUpperCase()}:`);
    console.log(`  User ID: ${user.id}`);
    console.log(`  Email: ${user.email}`);
    console.log(`  Role: ${user.role}`);
    console.log(`  JWT Token: ${token}`);
    console.log(`  Environment Variable: JWT_TOKEN_${key.toUpperCase().replace('_', '')}`);
    console.log('');
  });
  
  console.log('='.repeat(60));
  console.log('\n🔧 Postman Setup Instructions:\n');
  console.log('1. Create a new environment in Postman');
  console.log('2. Add the following variables:\n');
  
  Object.entries(tokens).forEach(([key, token]) => {
    const envVarName = `JWT_TOKEN_${key.toUpperCase().replace('_', '')}`;
    console.log(`   ${envVarName}: ${token}`);
  });
  
  console.log('\n3. Also add these variables:');
  console.log(`   BASE_URL: ${API_URL}/api`);
  console.log('   TEST_USER_ID: user-test-id');
  
  console.log('\n'.repeat(60));
  console.log('🧪 Testing Commands:\n');
  
  Object.entries(tokens).forEach(([key, token]) => {
    console.log(`# Test ${key.toUpperCase()} access:`);
    console.log(`curl -X GET "${API_URL}/api/tier/current" \\`);
    console.log(`  -H "Authorization: Bearer ${token}"`);
    console.log('');
  });
  
  console.log('='.repeat(60));
  console.log('\n💡 Testing Tips:\n');
  console.log('1. Start with public endpoints (no auth required):');
  console.log('   GET /api/tier/health');
  console.log('   GET /api/tier/list');
  console.log('');
  console.log('2. Test authentication with:');
  console.log('   GET /api/tier/current (requires valid JWT)');
  console.log('');
  console.log('3. Test authorization hierarchy:');
  console.log('   - Super Admin: Can access everything');
  console.log('   - Admin: Can update tiers');
  console.log('   - Faculty: Can read tier info');
  console.log('   - Student: Can read own tier');
  console.log('   - User: Limited access');
  console.log('');
  console.log('4. Test rate limiting by making rapid requests');
  console.log('5. Test error cases with invalid data');
  
  return tokens;
}

/**
 * Test a token against an endpoint
 */
async function testToken(token, endpoint = '/tier/current') {
  try {
    const response = await fetch(`${API_URL}/api${endpoint}`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      }
    });
    
    const data = await response.json();
    
    console.log(`🔍 Testing ${endpoint}:`);
    console.log(`   Status: ${response.status}`);
    console.log(`   Success: ${data.success}`);
    if (data.data) {
      console.log(`   Tier: ${data.data.tier}`);
    }
    if (data.error) {
      console.log(`   Error: ${data.error}`);
    }
    console.log('');
    
    return { status: response.status, data };
  } catch (error) {
    console.error(`❌ Test failed for ${endpoint}:`, error.message);
    return { status: 500, error: error.message };
  }
}

/**
 * Run comprehensive token tests
 */
async function testAllTokens() {
  console.log('🧪 Running Comprehensive Token Tests\n');
  console.log('='.repeat(60));
  
  const tokens = generateAllTokens();
  
  // Test all tokens
  for (const [userType, token] of Object.entries(tokens)) {
    console.log(`\n🔍 Testing ${userType.toUpperCase()} token:`);
    await testToken(token, '/tier/current');
  }
  
  // Test public endpoints
  console.log('\n🌐 Testing public endpoints:');
  await testToken('', '/tier/health');
  await testToken('', '/tier/list');
  
  // Test with invalid token
  console.log('\n❌ Testing invalid token:');
  await testToken('invalid-token-here', '/tier/current');
  
  console.log('='.repeat(60));
  console.log('✅ Token testing complete!');
}

/**
 * Generate Postman collection JSON
 */
function generatePostmanCollection() {
  const tokens = generateAllTokens();
  
  const collection = {
    info: {
      name: "Pricing Tier API - Test Collection",
      description: "Pre-configured requests for testing pricing tier endpoints",
      version: "1.0.0"
    },
    variable: [
      {
        key: "BASE_URL",
        value: `${API_URL}/api`,
        type: "string"
      }
    ],
    item: []
  };
  
  // Add basic requests
  const endpoints = [
    { name: "Health Check", method: "GET", path: "/tier/health", auth: false },
    { name: "List Tiers", method: "GET", path: "/tier/list", auth: false },
    { name: "Current Tier (Admin)", method: "GET", path: "/tier/current", auth: "admin" },
    { name: "Current Tier (User)", method: "GET", path: "/tier/current", auth: "user" },
    { name: "Get Features", method: "GET", path: "/tier/features", auth: "user" },
    { name: "Update Tier (Admin)", method: "POST", path: "/tier/update", auth: "admin" },
    { name: "Bulk Update (Super Admin)", method: "POST", path: "/tier/bulk-update", auth: "superAdmin" }
  ];
  
  endpoints.forEach(endpoint => {
    const request = {
      name: endpoint.name,
      request: {
        method: endpoint.method,
        header: [],
        url: {
          raw: "{{BASE_URL}}" + endpoint.path,
          host: ["{{BASE_URL}}"],
          path: endpoint.path.substring(1).split('/')
        }
      }
    };
    
    if (endpoint.auth) {
      request.request.header.push({
        key: "Authorization",
        value: `Bearer ${tokens[endpoint.auth]}`
      });
    }
    
    if (endpoint.method === "POST") {
      request.request.header.push({
        key: "Content-Type",
        value: "application/json"
      });
      
      if (endpoint.path === "/tier/update") {
        request.request.body = {
          mode: "raw",
          raw: JSON.stringify({
            newTier: "enterprise",
            reason: "Testing tier update"
          })
        };
      } else if (endpoint.path === "/tier/bulk-update") {
        request.request.body = {
          mode: "raw",
          raw: JSON.stringify({
            users: [
              { userId: "test-user-id", newTier: "professional" }
            ],
            reason: "Testing bulk update"
          })
        };
      }
    }
    
    collection.item.push(request);
  });
  
  // Save collection to file
  const fs = require('fs');
  fs.writeFileSync('pricing-tier-api-collection.json', JSON.stringify(collection, null, 2));
  console.log('📄 Postman collection saved to: pricing-tier-api-collection.json');
  
  return collection;
}

// Command line interface
if (require.main === module) {
  const args = process.argv.slice(2);
  
  if (args.includes('--test')) {
    testAllTokens();
  } else if (args.includes('--postman')) {
    generatePostmanCollection();
  } else if (args.includes('--help')) {
    console.log(`
Usage: node generate-test-tokens.js [options]

Options:
  --tokens     Generate JWT tokens (default)
  --test       Test all tokens against API
  --postman    Generate Postman collection
  --help       Show this help message

Environment Variables:
  JWT_SECRET   Your JWT secret key (default: 'your-jwt-secret-key-here')
  API_URL      Your API base URL (default: 'http://localhost:3080')
    `);
  } else {
    generateAllTokens();
  }
}

module.exports = {
  generateToken,
  generateAllTokens,
  testToken,
  testAllTokens,
  generatePostmanCollection,
  testUsers
};