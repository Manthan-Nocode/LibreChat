const axios = require('axios');

const BASE_URL = 'http://localhost:3080';

async function testLogin() {
  try {
    console.log('🚀 Testing Login...');
    
    const loginResponse = await axios.post(`${BASE_URL}/api/auth/login`, {
      email: 'manthantiwari@zohomail.in',
      password: 'Man@2023than'
    });
    
    console.log('✅ Login successful');
    console.log('Response data:', JSON.stringify(loginResponse.data, null, 2));
    
    const token = loginResponse.data.token;
    console.log('Token:', token);
    
    return token;
  } catch (error) {
    console.error('❌ Login failed:', error.response?.data || error.message);
    if (error.response) {
      console.error('Status:', error.response.status);
      console.error('Headers:', error.response.headers);
    }
    throw error;
  }
}

testLogin().catch(console.error);