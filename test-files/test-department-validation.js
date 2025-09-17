const axios = require('axios');
const fs = require('fs');

// Test data for department creation
const testDepartments = [
  {
    name: 'Test Department 1',
    code: 'TEST1',
    description: 'Test department for validation',
    settings: {
      defaultBudget: 10000,
      defaultDailyAPILimit: 100,
      defaultMonthlyAPILimit: 3000
    }
  },
  {
    name: 'Computer Science', // This should already exist
    code: 'CS',
    description: 'Existing department test',
    settings: {
      defaultBudget: 15000,
      defaultDailyAPILimit: 150,
      defaultMonthlyAPILimit: 4500
    }
  }
];

async function testDepartmentValidation() {
  console.log('🧪 Testing Department Name Validation...\n');
  
  // Get auth token
  let token;
  try {
    const tokenData = JSON.parse(fs.readFileSync('token.txt', 'utf8'));
    token = tokenData.token;
  } catch (error) {
    console.log('❌ No token found. Please login first.');
    return;
  }
  
  const config = {
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json'
    }
  };
  
  // Test 1: Create new department (should succeed)
  console.log('📝 Test 1: Creating new department...');
  try {
    const response = await axios.post(
      'http://localhost:3080/api/university/departments',
      testDepartments[0],
      config
    );
    
    console.log('✅ New department created successfully!');
    console.log('   Response:', response.data);
  } catch (error) {
    if (error.response) {
      console.log('❌ Failed to create new department:', error.response.data);
    } else {
      console.log('❌ Network error:', error.message);
    }
  }
  
  console.log('\n' + '='.repeat(50) + '\n');
  
  // Test 2: Try to create duplicate department (should fail)
  console.log('📝 Test 2: Attempting to create duplicate department...');
  try {
    const response = await axios.post(
      'http://localhost:3080/api/university/departments',
      testDepartments[1],
      config
    );
    
    console.log('❌ Unexpected success - duplicate department was created!');
  } catch (error) {
    if (error.response) {
      console.log('✅ Correctly rejected duplicate department:', error.response.data);
    } else {
      console.log('❌ Network error:', error.message);
    }
  }
  
  console.log('\n' + '='.repeat(50) + '\n');
  
  // Test 3: Check availability endpoint
  console.log('📝 Test 3: Testing availability check endpoint...');
  try {
    const response = await axios.get(
      'http://localhost:3080/api/university/departments/availability?name=Computer Science&code=CS',
      config
    );
    
    console.log('✅ Availability check response:', response.data);
  } catch (error) {
    if (error.response) {
      console.log('❌ Availability check failed:', error.response.data);
    } else {
      console.log('❌ Network error:', error.message);
    }
  }
  
  console.log('\n🎯 Department validation testing complete!');
}

// Run the test
testDepartmentValidation().catch(console.error);