const http = require('http');

// Test direct backend access
const testDirectBackend = async () => {
  console.log('🔍 Testing direct backend access...');

  // Test login directly with backend
  try {
    const response = await fetch('http://localhost:3080/api/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email: 'testadmin@university.edu',
        password: 'admin123'
      })
    });

    console.log(`✅ Direct backend login: ${response.status}`);

    if (response.ok) {
      const data = await response.json();
      console.log(`   Response:`, data);

      if (data.token) {
        console.log(`✅ Token received successfully`);

        // Test protected endpoint
        const protectedResponse = await fetch('http://localhost:3080/api/convos', {
          headers: {
            'Authorization': `Bearer ${data.token}`
          }
        });

        console.log(`✅ Protected endpoint with token: ${protectedResponse.status}`);
      }
    } else {
      const errorText = await response.text();
      console.log(`   Error: ${errorText}`);
    }

  } catch (error) {
    console.log(`❌ Direct backend test failed: ${error.message}`);
  }
};

testDirectBackend().catch(console.error);