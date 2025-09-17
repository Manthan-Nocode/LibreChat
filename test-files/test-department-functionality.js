const axios = require('axios');

// Test both department creation fix and status editing functionality
async function testDepartmentFunctionality() {
  console.log('🧪 Testing Department Functionality - Complete System Check\n');
  
  // Use admin token
  const token = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpZCI6IjY4YzNlOThlZTRiMThjNDg4YjgzNjA3ZiIsInVzZXJuYW1lIjoiYWRtaW4iLCJwcm92aWRlciI6ImxvY2FsIiwiZW1haWwiOiJhZG1pbkB1bml2ZXJzaXR5LmVkdSIsInJvbGUiOiJBRE1JTiIsImlhdCI6MTc1NzY2OTc5MSwiZXhwIjoxNzU3NjcwNjkxfQ.C9U_Tkv3lgxxJwXMJdjW_a2il_A4G47OtIIbiA-_AwQ';
  
  const config = {
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json'
    }
  };
  
  try {
    // Test 1: Department Creation (should work without false positives)
    console.log('📝 Test 1: Department Creation with Unique Name');
    const testDept = {
      name: 'Test Department Creation',
      code: 'TDC',
      description: 'Testing department creation without false positives',
      status: 'active',
      settings: {
        defaultBudget: 2000,
        defaultDailyAPILimit: 100,
        defaultMonthlyAPILimit: 3000,
        allowedModels: ['gpt-4o-mini', 'claude-haiku'],
        autoEnrollment: {
          enabled: false,
          emailDomains: [],
          emailPatterns: []
        }
      }
    };
    
    const createResponse = await axios.post('http://localhost:3080/api/university/departments', testDept, config);
    console.log('✅ Department created successfully:', createResponse.data.department.name);
    const createdDeptId = createResponse.data.department._id;
    
    // Test 2: Status Change
    console.log('\n📝 Test 2: Department Status Change');
    const statusUpdate = {
      status: 'inactive'
    };
    
    const statusResponse = await axios.put(`http://localhost:3080/api/university/departments/${createdDeptId}`, statusUpdate, config);
    console.log('✅ Status updated successfully:', statusResponse.data.department.status);
    
    // Test 3: Complete Department Edit
    console.log('\n📝 Test 3: Complete Department Edit');
    const completeUpdate = {
      name: 'Updated Test Department',
      code: 'UTD',
      description: 'Updated description',
      status: 'archived',
      settings: {
        defaultBudget: 3000,
        defaultDailyAPILimit: 150,
        defaultMonthlyAPILimit: 4500,
        allowedModels: ['gpt-4o-mini', 'claude-haiku', 'gemini-flash'],
        autoEnrollment: {
          enabled: true,
          emailDomains: ['test.university.edu'],
          emailPatterns: ['*test*']
        }
      }
    };
    
    const updateResponse = await axios.put(`http://localhost:3080/api/university/departments/${createdDeptId}`, completeUpdate, config);
    console.log('✅ Department updated successfully:', updateResponse.data.department.name);
    console.log('   Status:', updateResponse.data.department.status);
    console.log('   Budget:', updateResponse.data.department.settings.defaultBudget);
    
    // Test 4: Department Deletion
    console.log('\n📝 Test 4: Department Deletion');
    const deleteResponse = await axios.delete(`http://localhost:3080/api/university/departments/${createdDeptId}`, config);
    console.log('✅ Department deleted successfully:', deleteResponse.data.message);
    
    // Test 5: Availability Check
    console.log('\n📝 Test 5: Department Availability Check');
    const availabilityResponse = await axios.get(
      'http://localhost:3080/api/university/departments/availability?name=Computer Science&code=CS',
      config
    );
    console.log('✅ Availability check working:');
    console.log('   Name available:', availabilityResponse.data.available.name);
    console.log('   Code available:', availabilityResponse.data.available.code);
    
    console.log('\n🎉 All Department Functionality Tests Passed!');
    
  } catch (error) {
    console.error('❌ Test failed:', error.response?.data?.message || error.message);
    if (error.response?.data) {
      console.error('Error details:', JSON.stringify(error.response.data, null, 2));
    }
  }
}

// Run the test
testDepartmentFunctionality().catch(console.error);