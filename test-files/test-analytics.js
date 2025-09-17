const fetch = require('node-fetch');

async function testAnalytics() {
  try {
    // Login to get fresh token
    const loginResponse = await fetch('http://localhost:3080/api/auth/login', {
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
    console.log('Login response:', loginData);

    if (!loginData.token) {
      console.error('No token received');
      return;
    }

    // Test system analytics
    console.log('\n=== Testing System Analytics ===');
    const systemResponse = await fetch('http://localhost:3080/api/university/analytics/system', {
      headers: {
        'Authorization': `Bearer ${loginData.token}`
      }
    });

    const systemData = await systemResponse.json();
    console.log('System Analytics:', JSON.stringify(systemData, null, 2));

    // Test department analytics
    console.log('\n=== Testing Department Analytics ===');
    const deptResponse = await fetch('http://localhost:3080/api/university/analytics/departments', {
      headers: {
        'Authorization': `Bearer ${loginData.token}`
      }
    });

    const deptData = await deptResponse.json();
    console.log('Department Analytics:', JSON.stringify(deptData, null, 2));

  } catch (error) {
    console.error('Error:', error.message);
  }
}

testAnalytics();