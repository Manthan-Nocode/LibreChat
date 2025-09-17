// Detailed API security analysis
const fetch = require('node-fetch');

async function detailedSecurityAnalysis() {
  const baseUrl = 'http://localhost:3080';
  
  console.log('\n=== DETAILED API SECURITY ANALYSIS ===');
  
  // Test endpoints without authentication
  console.log('\n1. TESTING WITHOUT AUTHENTICATION:');
  const endpoints = [
    '/api/university/admin/budget/overview',
    '/api/university/admin/compliance/status', 
    '/api/university/health',
    '/api/university/admin/users',
    '/api/university/admin/analytics'
  ];
  
  for (const endpoint of endpoints) {
    try {
      const response = await fetch(`${baseUrl}${endpoint}`);
      console.log(`  ${endpoint}:`);
      console.log(`    Status: ${response.status}`);
      console.log(`    Content-Type: ${response.headers.get('content-type')}`);
      
      if (response.headers.get('content-type')?.includes('application/json')) {
        const data = await response.json();
        console.log(`    Response: ${JSON.stringify(data, null, 2).substring(0, 100)}...`);
      } else {
        const text = await response.text();
        console.log(`    Response: ${text.substring(0, 100)}...`);
      }
      console.log('');
    } catch (error) {
      console.log(`  ${endpoint}: ERROR - ${error.message}\n`);
    }
  }
  
  // Test with admin authentication
  console.log('\n2. TESTING WITH ADMIN AUTHENTICATION:');
  try {
    const loginResponse = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'elena.rodriguez@extensionlabs.edu',
        password: 'superadmin123'
      })
    });
    
    if (loginResponse.ok) {
      const loginData = await loginResponse.json();
      const token = loginData.token;
      const headers = {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      };
      
      console.log('✅ Admin login successful');
      
      // Test endpoints with admin token
      for (const endpoint of endpoints) {
        try {
          const response = await fetch(`${baseUrl}${endpoint}`, { headers });
          console.log(`  ${endpoint} (with admin):`);
          console.log(`    Status: ${response.status}`);
          
          if (response.ok && response.headers.get('content-type')?.includes('application/json')) {
            const data = await response.json();
            console.log(`    Success: ${data.success}`);
            if (data.data) {
              if (data.data.departments) {
                console.log(`    Departments: ${data.data.departments.length}`);
              }
              if (data.data.overallCompliance) {
                console.log(`    Compliance: ${data.data.overallCompliance}%`);
              }
            }
          }
          console.log('');
        } catch (error) {
          console.log(`  ${endpoint}: ERROR - ${error.message}\n`);
        }
      }
    } else {
      console.log('❌ Admin login failed');
    }
  } catch (error) {
    console.log(`❌ Login error: ${error.message}`);
  }
  
  // Test middleware configuration
  console.log('\n3. MIDDLEWARE ANALYSIS:');
  console.log('Issue: Some endpoints returning data without authentication');
  console.log('This suggests:');
  console.log('  - Authentication middleware not properly applied');
  console.log('  - Endpoints may be mounted before authentication');
  console.log('  - CORS or other middleware interfering');
  
  // Check university routes in server
  console.log('\n4. ROUTING ANALYSIS:');
  console.log('From server/index.js analysis:');
  console.log('  - University routes mounted at: app.use(\'/api/university\', routes.university)');
  console.log('  - Some direct endpoints added (health, budget/overview)');
  console.log('  - Direct endpoints may bypass authentication');
  
  console.log('\n5. RECOMMENDATIONS:');
  console.log('  1. Ensure all university endpoints require authentication');
  console.log('  2. Apply authentication middleware before route mounting');
  console.log('  3. Test with different user roles');
  console.log('  4. Implement proper error responses');
  console.log('  5. Add rate limiting for sensitive endpoints');
}

detailedSecurityAnalysis();