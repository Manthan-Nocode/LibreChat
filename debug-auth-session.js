const fetch = require('node-fetch');

const testAuthFlow = async () => {
  console.log('🔐 Testing authentication flow...');
  
  try {
    // Step 1: Login
    console.log('\n1️⃣ Attempting login...');
    const loginResponse = await fetch('http://localhost:3080/api/auth/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email: 'manthantiwari@zohomail.in',
        password: 'Man@2023than'
      })
    });
    
    const loginData = await loginResponse.json();
    console.log('Login response status:', loginResponse.status);
    console.log('Login response headers:', Object.fromEntries(loginResponse.headers.entries()));
    
    if (loginData.token) {
      console.log('✅ Login successful - token received');
      console.log('Token (first 20 chars):', loginData.token.substring(0, 20) + '...');
      
      // Extract cookies from response
      const cookies = loginResponse.headers.get('set-cookie');
      console.log('Cookies:', cookies);
      
      // Step 2: Test protected route with token
      console.log('\n2️⃣ Testing protected route with token...');
      const userResponse = await fetch('http://localhost:3080/api/user', {
        headers: {
          'Authorization': `Bearer ${loginData.token}`,
          'Content-Type': 'application/json',
          'Cookie': cookies || ''
        }
      });
      
      console.log('User API response status:', userResponse.status);
      const userData = await userResponse.json();
      
      if (userResponse.status === 200) {
        console.log('✅ Protected route access successful');
        console.log('User data:', JSON.stringify(userData, null, 2));
      } else {
        console.log('❌ Protected route access failed');
        console.log('Error:', userData);
      }
      
      // Step 3: Test role endpoints
      console.log('\n3️⃣ Testing role endpoints...');
      const roleResponse = await fetch('http://localhost:3080/api/roles/super_admin', {
        headers: {
          'Authorization': `Bearer ${loginData.token}`,
          'Content-Type': 'application/json',
          'Cookie': cookies || ''
        }
      });
      
      console.log('Role API response status:', roleResponse.status);
      const roleData = await roleResponse.json();
      
      if (roleResponse.status === 200) {
        console.log('✅ Role endpoint access successful');
        console.log('Role data:', roleData);
      } else {
        console.log('❌ Role endpoint access failed');
        console.log('Role error:', roleData);
      }
      
    } else {
      console.log('❌ Login failed - no token received');
      console.log('Response:', loginData);
    }
    
  } catch (error) {
    console.log('❌ Test failed:', error.message);
  }
};

testAuthFlow();
