// Debug login issue
const fetch = require('node-fetch');

async function debugLogin() {
  const baseUrl = 'http://localhost:3080';
  
  try {
    console.log('Testing login...');
    const response = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'elena.rodriguez@extensionlabs.edu',
        password: 'superadmin123'
      })
    });
    
    console.log('Response status:', response.status);
    console.log('Response headers:', response.headers.raw());
    
    const text = await response.text();
    console.log('Response body:', text);
    
    try {
      const json = JSON.parse(text);
      console.log('Parsed JSON:', json);
    } catch (e) {
      console.log('Not JSON response');
    }
    
  } catch (error) {
    console.error('Error:', error.message);
  }
}

debugLogin();