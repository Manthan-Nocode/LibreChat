const axios = require('axios');

const BASE_URL = 'http://localhost:3080';
const LOGIN_EMAIL = 'manthantiwari@zohomail.in';
const LOGIN_PASSWORD = 'Man@2023than';

async function testDepartmentDeletion() {
    let authToken;
    
    try {
        console.log('🔐 Testing login...');
        const loginResponse = await axios.post(`${BASE_URL}/api/auth/login`, {
            email: LOGIN_EMAIL,
            password: LOGIN_PASSWORD
        });
        
        console.log('📄 Login response received');
        
        if (loginResponse.data && loginResponse.data.token) {
            authToken = loginResponse.data.token;
            console.log('✅ Login successful');
            console.log('👤 User:', loginResponse.data.user.name);
            console.log('🔑 Role:', loginResponse.data.user.role);
            console.log('🏢 Department:', loginResponse.data.user.department);
        } else {
            console.log('❌ Login failed');
            console.log('📄 Response data:', JSON.stringify(loginResponse.data, null, 2));
            return;
        }
        
        // Test getting departments first
        console.log('\n📋 Testing department list...');
        const departmentsResponse = await axios.get(`${BASE_URL}/api/university/departments`, {
            headers: {
                'Authorization': `Bearer ${authToken}`
            }
        });
        
        if (departmentsResponse.data.success) {
            console.log('✅ Departments fetched successfully');
            console.log('📊 Total departments:', departmentsResponse.data.departments.length);
            
            if (departmentsResponse.data.departments.length > 0) {
                const firstDept = departmentsResponse.data.departments[0];
                console.log('🏢 First department:', firstDept.name);
                console.log('🆔 Department ID:', firstDept._id);
                
                // Try to delete the first department (this should fail if it has users)
                console.log('\n🗑️ Testing department deletion...');
                try {
                    const deleteResponse = await axios.delete(`${BASE_URL}/api/university/departments/${firstDept._id}`, {
                        headers: {
                            'Authorization': `Bearer ${authToken}`,
                            'Content-Type': 'application/json'
                        },
                        data: {
                            transferTo: null // Try without transfer first
                        }
                    });
                    
                    console.log('✅ Delete request response:', deleteResponse.status);
                    console.log('📄 Response data:', JSON.stringify(deleteResponse.data, null, 2));
                } catch (deleteError) {
                    if (deleteError.response) {
                        console.log('❌ Delete failed with status:', deleteError.response.status);
                        console.log('📄 Error response:', JSON.stringify(deleteError.response.data, null, 2));
                        console.log('🔍 This might be expected if the department has users');
                    } else {
                        console.log('❌ Delete failed with error:', deleteError.message);
                    }
                }
            } else {
                console.log('ℹ️ No departments found to test deletion');
            }
        } else {
            console.log('❌ Failed to fetch departments:', departmentsResponse.data.message);
        }
        
    } catch (error) {
        console.error('❌ Test failed:', error.message);
        if (error.response) {
            console.log('📄 Error response:', JSON.stringify(error.response.data, null, 2));
        }
    }
}

// Run the test
testDepartmentDeletion();