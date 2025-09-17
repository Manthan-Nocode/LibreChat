const fetch = require('node-fetch');

async function testLogin() {
  try {
    console.log('Testing login...');

    // Test login with the super admin credentials
    const loginResponse = await fetch('http://localhost:3080/api/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        email: 'elena.rodriguez@extensionlabs.edu',
        password: 'superadmin123'
      })
    });

    console.log('Login response status:', loginResponse.status);
    const loginData = await loginResponse.text();
    console.log('Login response body:', loginData);

    if (loginResponse.ok) {
      const { token } = JSON.parse(loginData);
      console.log('Got token:', token ? token.substring(0, 50) + '...' : 'No token');

      // Test the university endpoint with this token
      if (token) {
        console.log('\nTesting university endpoint...');
        const authResponse = await fetch('http://localhost:3080/api/university/admin/verify-access', {
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          }
        });

        console.log('Auth response status:', authResponse.status);
        console.log('Auth response body:', await authResponse.text());
      }
    }

  } catch (error) {
    console.error('Error:', error.message);
  }
}

testLogin();