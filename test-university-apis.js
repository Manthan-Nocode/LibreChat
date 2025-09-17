const fetch = require('node-fetch');

// List of university admin endpoints to test
const endpoints = [
  // Basic endpoints (no auth required)
  { path: '/api/university/admin/test-simple', auth: false },
  
  // Admin endpoints (auth required)
  { path: '/api/university/admin/dashboard', auth: true },
  { path: '/api/university/admin/overview', auth: true },
  { path: '/api/university/admin/users', auth: true },
  { path: '/api/university/admin/budget/overview', auth: true },
  { path: '/api/university/admin/verify-access', auth: true },
  { path: '/api/university/admin/compliance/status', auth: true },
  
  // Main server university endpoints
  { path: '/api/university/health', auth: true },
  { path: '/api/university/admin/budget/overview', auth: true }
];

async function testEndpoints() {
  const baseUrl = 'http://localhost:3080';
  
  console.log('=== UNIVERSITY API ENDPOINT TESTS ===\n');
  
  for (const endpoint of endpoints) {
    try {
      console.log(`Testing: ${endpoint.path}`);
      
      const options = {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json'
        }
      };
      
      // Add dummy auth header for auth-required endpoints  
      if (endpoint.auth) {
        options.headers['Authorization'] = 'Bearer dummy_token';
      }
      
      const response = await fetch(`${baseUrl}${endpoint.path}`, options);
      
      console.log(`Status: ${response.status} ${response.statusText}`);
      
      if (response.status === 404) {
        console.log('❌ Endpoint NOT FOUND');
      } else if (response.status === 401) {
        console.log('🔐 Authentication required (expected)');
      } else if (response.status === 200) {
        console.log('✅ Endpoint available');
        const data = await response.json();
        console.log(`Response: ${data.message || 'Success'}`);
      } else {
        console.log(`⚠️  Unexpected status: ${response.status}`);
      }
      
    } catch (error) {
      console.log(`❌ Error: ${error.message}`);
    }
    
    console.log('---\n');
  }
}

testEndpoints().then(() => {
  console.log('API tests completed');
  process.exit(0);
}).catch(error => {
  console.error('Test suite failed:', error);
  process.exit(1);
});