const http = require('http');

// Test frontend-backend connectivity through frontend proxy
const testFrontendBackend = async () => {
  console.log('🔍 Testing frontend-backend connectivity...');

  // Test frontend health check through proxy
  try {
    const response = await fetch('http://localhost:3090/api/health');
    console.log(`✅ Frontend → Backend health: ${response.status}`);
  } catch (error) {
    console.log(`❌ Frontend → Backend health failed: ${error.message}`);
  }

  // Test frontend login through proxy
  try {
    const response = await fetch('http://localhost:3090/api/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({})
    });
    console.log(`✅ Frontend → Backend login: ${response.status}`);
  } catch (error) {
    console.log(`❌ Frontend → Backend login failed: ${error.message}`);
  }

  // Test frontend protected endpoint through proxy
  try {
    const response = await fetch('http://localhost:3090/api/convos');
    console.log(`✅ Frontend → Backend protected: ${response.status}`);
  } catch (error) {
    console.log(`❌ Frontend → Backend protected failed: ${error.message}`);
  }
};

testFrontendBackend().catch(console.error);