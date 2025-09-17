const axios = require('axios');
const fs = require('fs');

async function login() {
  console.log('🔐 Logging in to get authentication token...');
  
  try {
    const response = await axios.post('http://localhost:3080/api/auth/login', {
      email: 'manthantiwari@zohomail.in',
      password: 'password123' // Use the actual password
    });
    
    const token = response.data.token;
    
    // Save token to file
    fs.writeFileSync('token.txt', JSON.stringify({ token, timestamp: new Date().toISOString() }));
    
    console.log('✅ Login successful!');
    console.log('📝 Token saved to token.txt');
    console.log('🔑 Token length:', token.length);
    
    return token;
  } catch (error) {
    console.error('❌ Login failed:', error.response?.data || error.message);
    return null;
  }
}

// Run login
login().catch(console.error);