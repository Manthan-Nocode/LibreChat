const http = require('http');

// Test actual login flow
const testLoginFlow = async () => {
  console.log('🔍 Testing login flow...');

  // Test login with valid credentials
  try {
    const response = await fetch('http://localhost:3090/api/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email: 'testadmin@university.edu',
        password: 'admin123'
      })
    });

    const data = await response.json();
    console.log(`✅ Login response: ${response.status}`);
    console.log(`   Response data:`, data);

    if (response.status === 200 && data.token) {
      console.log(`✅ Login successful, token received`);

      // Test protected endpoint with token
      const protectedResponse = await fetch('http://localhost:3090/api/convos', {
        headers: {
          'Authorization': `Bearer ${data.token}`
        }
      });

      console.log(`✅ Protected endpoint with token: ${protectedResponse.status}`);

    } else {
      console.log(`❌ Login failed or no token received`);
    }

  } catch (error) {
    console.log(`❌ Login test failed: ${error.message}`);
  }

  // Test login with invalid credentials
  try {
    const response = await fetch('http://localhost:3090/api/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email: 'invalid@test.com',
        password: 'wrongpassword'
      })
    });

    console.log(`✅ Invalid login response: ${response.status}`);

  } catch (error) {
    console.log(`❌ Invalid login test failed: ${error.message}`);
  }
};

testLoginFlow().catch(console.error);