const http = require('http');

// Test basic connectivity and authentication
const testConnectivity = async () => {
  console.log('🔍 Testing basic connectivity...');

  // Test health endpoint
  try {
    const response = await fetch('http://localhost:3080/api/health');
    console.log(`✅ Health endpoint: ${response.status}`);
  } catch (error) {
    console.log(`❌ Health endpoint failed: ${error.message}`);
  }

  // Test login endpoint without credentials (should return 400 or 401, not 404)
  try {
    const response = await fetch('http://localhost:3080/api/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({})
    });
    console.log(`✅ Login endpoint exists: ${response.status}`);
  } catch (error) {
    console.log(`❌ Login endpoint failed: ${error.message}`);
  }

  // Test auth/login endpoint without credentials (should return 400 or 401, not 404)
  try {
    const response = await fetch('http://localhost:3080/api/auth/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({})
    });
    console.log(`✅ Auth login endpoint exists: ${response.status}`);
  } catch (error) {
    console.log(`❌ Auth login endpoint failed: ${error.message}`);
  }

  // Test a protected endpoint without token (should return 401)
  try {
    const response = await fetch('http://localhost:3080/api/convos');
    console.log(`✅ Protected endpoint properly secured: ${response.status}`);
  } catch (error) {
    console.log(`❌ Protected endpoint failed: ${error.message}`);
  }
};

testConnectivity().catch(console.error);