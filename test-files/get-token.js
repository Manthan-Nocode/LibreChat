const axios = require('axios');

async function loginAndGetToken() {
  try {
    const response = await axios.post('http://localhost:3080/api/auth/login', {
      email: 'admin@university.edu',
      password: 'admin123'
    });
    
    console.log('✅ Login successful');
    console.log('Token:', response.data.token);
    return response.data.token;
  } catch (error) {
    console.error('❌ Login failed:', error.response?.data?.message || error.message);
    return null;
  }
}

loginAndGetToken();