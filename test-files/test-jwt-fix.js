const jwt = require('jsonwebtoken');
const axios = require('axios');

// Test configuration
const BASE_URL = 'http://localhost:3080';
const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key';

// Test user credentials (replace with actual admin user)
const adminCredentials = {
  email: 'admin@university.edu',
  password: 'admin123'
};

/**
 * Test admin login and decode JWT token
 */
async function testAdminLogin() {
  try {
    console.log('🔐 Testing admin login...');
    
    const response = await axios.post(`${BASE_URL}/api/auth/login`, adminCredentials);
    
    if (response.data && response.data.token) {
      console.log('✅ Login successful');
      
      // Decode JWT token
      const decoded = jwt.decode(response.data.token, { complete: true });
      
      console.log('\n📋 JWT Token Structure:');
      console.log('Header:', decoded.header);
      console.log('\nPayload:', decoded.payload);
      
      // Check required fields
      const payload = decoded.payload;
      const requiredFields = ['role', 'isUniversityAdmin', 'isSuperAdmin'];
      
      console.log('\n🔍 Admin Field Verification:');
      requiredFields.forEach(field => {
        const value = payload[field];
        const status = value !== undefined ? '✅' : '❌';
        console.log(`${status} ${field}: ${JSON.stringify(value)}`);
      });
      
      return response.data.token;
    } else {
      console.log('❌ No token received in response');
      return null;
    }
  } catch (error) {
    console.log('❌ Login failed:', error.message);
    if (error.response) {
      console.log('Status:', error.response.status);
      console.log('Data:', error.response.data);
    }
    return null;
  }
}

/**
 * Test dashboard endpoint
 */
async function testDashboardEndpoint(token) {
  try {
    console.log('\n🌐 Testing dashboard endpoint...');
    
    const response = await axios.get(
      `${BASE_URL}/api/university/admin/dashboard?timeframe=24h`,
      {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      }
    );
    
    console.log('✅ Dashboard endpoint response:');
    console.log('Status:', response.status);
    console.log('Data:', JSON.stringify(response.data, null, 2));
    
    return response.data;
  } catch (error) {
    console.log('❌ Dashboard endpoint failed:', error.message);
    if (error.response) {
      console.log('Status:', error.response.status);
      console.log('Data:', error.response.data);
    }
    return null;
  }
}

/**
 * Main test function
 */
async function runTests() {
  console.log('🚀 Starting JWT Authentication Tests');
  console.log('=====================================');
  
  // Test 1: Admin login and JWT token structure
  const token = await testAdminLogin();
  
  if (!token) {
    console.log('\n❌ Tests aborted: Could not obtain admin token');
    return;
  }
  
  // Test 2: Dashboard endpoint
  const dashboardData = await testDashboardEndpoint(token);
  
  console.log('\n📊 Test Results Summary:');
  console.log('========================');
  console.log('JWT Token Generation:', token ? '✅ PASS' : '❌ FAIL');
  console.log('Dashboard Access:', dashboardData ? '✅ PASS' : '❌ FAIL');
  
  if (token && dashboardData) {
    console.log('\n🎉 ALL TESTS PASSED! The JWT authentication fix is working correctly.');
  } else {
    console.log('\n⚠️  Some tests failed. Check the output above for details.');
  }
}

// Run tests
runTests().catch(console.error);