const axios = require('axios');

// Test the availability endpoint directly to check validation logic
async function testAvailabilityEndpoint() {
  console.log('🧪 Testing Department Availability Endpoint...\n');
  
  // Use a token from the server logs (this is just for testing the validation logic)
  const testToken = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpZCI6IjY4YTdiNjFkYjA3ZmUwMzkxNDY5YzQ3IiwidXNlcm5hbWUiOiJtYW50aGFudGl3YXJpQHpvaG9tYWlsLmluIiwicHJvdmlkZXIiOiJsb2NhbCIsImVtYWlsIjoibWFudGhhbnRpd2FyaUB6b2hvbWFpbC5pbiIsInJvbGUiOiJTVVBFUl9BRE1JTiIsImlhdCI6MTc1NzUzNjExOSwiZXhwIjoxNzU3NTM3MDE5fQ.qOh3Pk0QyfNuwtOLV0GrqVdc68x3_o5QXGTE9_swrhQ';
  
  const config = {
    headers: {
      'Authorization': `Bearer ${testToken}`,
      'Content-Type': 'application/json'
    }
  };
  
  // Test cases
  const testCases = [
    { name: 'Computer Science', code: 'CS', expected: false }, // Should exist
    { name: 'New Test Department', code: 'NTD', expected: true }, // Should be available
    { name: 'computer science', code: 'cs', expected: false }, // Should be case-insensitive match
    { name: 'Engineering Department', code: 'ENG', expected: false }, // Should exist
  ];
  
  for (const testCase of testCases) {
    console.log(`📝 Testing: ${testCase.name} (${testCase.code})`);
    console.log(`   Expected: ${testCase.expected ? 'Available' : 'Not Available'}`);
    
    try {
      const response = await axios.get(
        `http://localhost:3080/api/university/departments/availability?name=${encodeURIComponent(testCase.name)}&code=${testCase.code}`,
        config
      );
      
      const result = response.data;
      const actualNameAvailable = result.available?.name;
      const actualCodeAvailable = result.available?.code;
      
      console.log(`   Actual - Name: ${actualNameAvailable ? 'Available' : 'Not Available'}`);
      console.log(`   Actual - Code: ${actualCodeAvailable ? 'Available' : 'Not Available'}`);
      
      // Check if our expectation matches
      const nameMatch = actualNameAvailable === testCase.expected;
      const codeMatch = actualCodeAvailable === (testCase.expected || !result.existing?.code);
      
      if (nameMatch && codeMatch) {
        console.log('   ✅ Test PASSED');
      } else {
        console.log('   ❌ Test FAILED');
        console.log(`   Expected name: ${testCase.expected}, Got: ${actualNameAvailable}`);
        console.log(`   Existing department: ${result.existing?.name || 'None'}`);
      }
      
    } catch (error) {
      console.log('   ❌ Request failed:', error.response?.data?.message || error.message);
    }
    
    console.log('   ' + '-'.repeat(40));
  }
  
  console.log('\n🎯 Availability endpoint testing complete!');
}

// Run the test
testAvailabilityEndpoint().catch(console.error);