// Test API endpoint security
const fetch = require('node-fetch');

async function testAPISecurity() {
  const baseUrl = 'http://localhost:3080';
  
  console.log('\n=== API ENDPOINT SECURITY TEST ===');
  console.log('Testing unauthorized access blocking for university endpoints');

  const endpoints = [
    // University admin endpoints
    '/api/university/admin/budget/overview',
    '/api/university/admin/compliance/status',
    '/api/university/admin/users',
    '/api/university/admin/analytics',
    
    // University budget endpoints
    '/api/university/budget',
    '/api/university/budget/transfer-test',
    
    // University general endpoints
    '/api/university/health',
  ];

  let passedTests = 0;
  let totalTests = 0;

  // Test 1: No authentication
  console.log('\n1. Testing endpoints without authentication...');
  for (const endpoint of endpoints) {
    totalTests++;
    try {
      const response = await fetch(`${baseUrl}${endpoint}`);
      const data = await response.json();
      
      if (response.status === 401 || (data.success === false && data.message.includes('Unauthorized'))) {
        console.log(`  ✅ ${endpoint}: Properly blocked (401 Unauthorized)`);
        passedTests++;
      } else if (response.status === 404) {
        console.log(`  ⚠️  ${endpoint}: Endpoint not found (404)`);
      } else {
        console.log(`  ❌ ${endpoint}: Should be blocked but returned ${response.status}`);
      }
    } catch (error) {
      console.log(`  ❌ ${endpoint}: Error - ${error.message}`);
    }
  }

  // Test 2: Invalid token
  console.log('\n2. Testing endpoints with invalid token...');
  const invalidHeaders = {
    'Authorization': 'Bearer invalid_token_12345',
    'Content-Type': 'application/json'
  };

  for (const endpoint of endpoints) {
    totalTests++;
    try {
      const response = await fetch(`${baseUrl}${endpoint}`, { headers: invalidHeaders });
      const data = await response.json();
      
      if (response.status === 401 || (data.success === false && (data.message.includes('Unauthorized') || data.message.includes('token')))) {
        console.log(`  ✅ ${endpoint}: Properly blocked (Invalid token)`);
        passedTests++;
      } else if (response.status === 404) {
        console.log(`  ⚠️  ${endpoint}: Endpoint not found (404)`);
      } else {
        console.log(`  ❌ ${endpoint}: Should be blocked but returned ${response.status}`);
      }
    } catch (error) {
      console.log(`  ❌ ${endpoint}: Error - ${error.message}`);
    }
  }

  // Test 3: Valid token but wrong role (if possible)
  console.log('\n3. Testing role-based access control...');
  
  // First, try to login as a regular user (not admin)
  try {
    const loginResponse = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'john.doe@extensionlabs.edu',
        password: 'password123'
      })
    });

    if (loginResponse.ok) {
      const loginData = await loginResponse.json();
      const userToken = loginData.token;
      const userHeaders = {
        'Authorization': `Bearer ${userToken}`,
        'Content-Type': 'application/json'
      };

      // Test admin endpoints with user token
      const adminEndpoints = [
        '/api/university/admin/budget/overview',
        '/api/university/admin/users',
        '/api/university/admin/analytics'
      ];

      for (const endpoint of adminEndpoints) {
        totalTests++;
        try {
          const response = await fetch(`${baseUrl}${endpoint}`, { headers: userHeaders });
          const data = await response.json();
          
          if (response.status === 403 || (data.success === false && data.message.includes('permissions'))) {
            console.log(`  ✅ ${endpoint}: Properly blocked (Insufficient permissions)`);
            passedTests++;
          } else if (response.status === 404) {
            console.log(`  ⚠️  ${endpoint}: Endpoint not found (404)`);
          } else {
            console.log(`  ❌ ${endpoint}: Should require admin but returned ${response.status}`);
          }
        } catch (error) {
          console.log(`  ❌ ${endpoint}: Error - ${error.message}`);
        }
      }
    } else {
      console.log('  ℹ️  Could not test with regular user - login failed');
    }
  } catch (error) {
    console.log('  ℹ️  Could not test with regular user - error:', error.message);
  }

  // Test 4: CORS security
  console.log('\n4. Testing CORS security...');
  try {
    const response = await fetch(`${baseUrl}/api/university/health`, {
      method: 'GET',
      headers: {
        'Origin': 'http://malicious-site.com',
        'Content-Type': 'application/json'
      }
    });
    
    const corsHeader = response.headers.get('access-control-allow-origin');
    if (!corsHeader || corsHeader === '' || !corsHeader.includes('malicious-site.com')) {
      console.log('  ✅ CORS properly configured - blocked malicious origin');
      passedTests++;
    } else {
      console.log('  ❌ CORS misconfigured - allows malicious origin');
    }
    totalTests++;
  } catch (error) {
    console.log('  ❌ CORS test error:', error.message);
  }

  // Test 5: Method not allowed
  console.log('\n5. Testing HTTP method restrictions...');
  try {
    const response = await fetch(`${baseUrl}/api/university/health`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' }
    });
    
    if (response.status === 405 || response.status === 404) {
      console.log('  ✅ DELETE method properly blocked');
      passedTests++;
    } else {
      console.log(`  ❌ DELETE method should be blocked but returned ${response.status}`);
    }
    totalTests++;
  } catch (error) {
    console.log('  ❌ Method test error:', error.message);
  }

  // Summary
  console.log('\n=== API SECURITY TEST SUMMARY ===');
  console.log(`Tests passed: ${passedTests}/${totalTests}`);
  console.log(`Security score: ${Math.round((passedTests / totalTests) * 100)}%`);
  
  if (passedTests === totalTests) {
    console.log('\n🎉 All security tests passed!');
    console.log('The system properly protects against:');
    console.log('  - Unauthorized access (no token)');
    console.log('  - Invalid authentication tokens');
    console.log('  - Role-based access violations');
    console.log('  - Cross-origin attacks (CORS)');
    console.log('  - Improper HTTP methods');
  } else {
    console.log('\n⚠️  Some security issues detected:');
    console.log(`  - ${totalTests - passedTests} vulnerabilities found`);
    console.log('  Review failed tests above for details');
  }

  return {
    passed: passedTests,
    total: totalTests,
    score: Math.round((passedTests / totalTests) * 100)
  };
}

testAPISecurity();