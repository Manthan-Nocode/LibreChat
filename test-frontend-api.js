const fetch = require('node-fetch');

async function testFrontendAPIPatterns() {
  console.log('=== Testing Frontend API Call Patterns ===');

  // Step 1: Get token like frontend does
  console.log('\n1. Getting authentication token...');
  const loginResponse = await fetch('http://localhost:3090/api/auth/login', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      email: 'manthantiwari@zohomail.in',
      password: 'Man@2023than'
    })
  });

  const loginData = await loginResponse.json();
  const token = loginData.token;
  console.log('Token obtained:', token ? 'Yes' : 'No');

  // Step 2: Test various frontend API endpoints
  console.log('\n2. Testing common frontend API endpoints...');

  const endpoints = [
    '/api/user',
    '/api/roles',
    '/api/config',
    '/api/endpoints',
    '/api/models',
    '/api/convos',
    '/api/university/admin/verify-access',
    '/api/university/admin/budget/overview',
  ];

  for (const endpoint of endpoints) {
    try {
      console.log(`\nTesting: ${endpoint}`);
      const response = await fetch(`http://localhost:3090${endpoint}`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        }
      });

      console.log(`Status: ${response.status}`);

      if (response.ok) {
        const data = await response.json();
        console.log(`✅ Success: ${typeof data === 'object' ? 'Object received' : 'Data received'}`);
      } else {
        const errorText = await response.text();
        console.log(`❌ Error: ${errorText.substring(0, 200)}`);
      }
    } catch (error) {
      console.log(`❌ Network error: ${error.message}`);
    }
  }

  // Step 3: Test CORS headers
  console.log('\n3. Testing CORS headers...');
  try {
    const corsResponse = await fetch('http://localhost:3090/api/user', {
      method: 'OPTIONS',
      headers: {
        'Origin': 'http://localhost:3090',
        'Access-Control-Request-Method': 'GET',
        'Access-Control-Request-Headers': 'Authorization'
      }
    });

    console.log('CORS preflight status:', corsResponse.status);
    console.log('CORS headers:', Object.fromEntries(corsResponse.headers.entries()));
  } catch (error) {
    console.log('CORS test error:', error.message);
  }

  console.log('\n=== Test Complete ===');
}

testFrontendAPIPatterns().catch(console.error);