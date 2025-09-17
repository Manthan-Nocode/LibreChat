const fetch = require('node-fetch');

async function testFrontendLogin() {
  try {
    console.log('=== Testing Frontend Login Flow ===');

    // Step 1: Login to get token
    console.log('\n1. Logging in...');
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

    console.log('Login status:', loginResponse.status);
    const loginData = await loginResponse.json();

    if (!loginResponse.ok) {
      console.log('Login failed:', loginData);
      return;
    }

    console.log('Login successful!');
    const { token, user } = loginData;
    console.log('User role:', user.role);
    console.log('University admin:', user.isUniversityAdmin);

    // Step 2: Test university access
    console.log('\n2. Testing university access...');
    const uniResponse = await fetch('http://localhost:3090/api/university/admin/verify-access', {
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      }
    });

    console.log('University access status:', uniResponse.status);
    const uniData = await uniResponse.json();
    console.log('University response:', uniData);

    // Step 3: Test some other endpoints that might be causing issues
    console.log('\n3. Testing other endpoints...');

    // Test user endpoint
    const userResponse = await fetch('http://localhost:3090/api/user', {
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      }
    });
    console.log('User endpoint status:', userResponse.status);
    if (!userResponse.ok) {
      const userData = await userResponse.json();
      console.log('User endpoint error:', userData);
    }

    // Test config endpoint
    const configResponse = await fetch('http://localhost:3090/api/config', {
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      }
    });
    console.log('Config endpoint status:', configResponse.status);
    if (!configResponse.ok) {
      const configData = await configResponse.json();
      console.log('Config endpoint error:', configData);
    }

    console.log('\n=== Test Complete ===');

  } catch (error) {
    console.error('Test error:', error.message);
  }
}

testFrontendLogin();