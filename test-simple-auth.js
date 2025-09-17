const axios = require('axios');

/**
 * Simple Authentication Test
 * Tests basic login and JWT functionality
 */

const BASE_URL = 'http://localhost:3080';
const ADMIN_EMAIL = 'manthantiwari@zohomail.in';
const ADMIN_PASSWORD = 'Man@2023than';

async function testSimpleAuth() {
  console.log('🧪 Starting Simple Authentication Test\n');

  try {
    // Test different login endpoints
    const loginEndpoints = [
      '/api/auth/login',
      '/api/login'
    ];

    for (const endpoint of loginEndpoints) {
      try {
        console.log(`🔍 Testing login endpoint: ${endpoint}`);
        const response = await axios.post(`${BASE_URL}${endpoint}`, {
          email: ADMIN_EMAIL,
          password: ADMIN_PASSWORD
        });

        console.log('✅ Login successful!');
        console.log('📋 Response:', response.data);

        if (response.data.token) {
          // Test JWT token
          const authHeader = { Authorization: `Bearer ${response.data.token}` };
          console.log('\n🔍 Testing JWT token...');

          try {
            const meResponse = await axios.get(`${BASE_URL}/api/user`, { headers: authHeader });
            console.log('✅ JWT token valid!');
            console.log('👤 User data:', meResponse.data);
            return true;
          } catch (error) {
            console.log('❌ JWT validation failed:', error.response?.data || error.message);
          }
        }
        break;
      } catch (error) {
        if (error.response?.status === 404) {
          console.log(`❌ Endpoint not found: ${endpoint}`);
        } else {
          console.log(`❌ Login failed for ${endpoint}:`);
          console.log('   Status:', error.response?.status);
          console.log('   Data:', error.response?.data);
          console.log('   Message:', error.message);
        }
      }
    }

    console.log('\n❌ All login endpoints failed');
    return false;

  } catch (error) {
    console.log('❌ Test error:', error.message);
  }
}

// Execute the test
testSimpleAuth();