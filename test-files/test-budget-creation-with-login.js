const axios = require('axios');

const BASE_URL = 'http://localhost:3080';
const LOGIN_EMAIL = 'manthantiwari@zohomail.in';
const LOGIN_PASSWORD = 'Man@2023than';

async function testBudgetCreationWithFreshLogin() {
    console.log('🧪 Testing Budget Creation with Fresh Login\n');
    
    let authToken;
    
    try {
        // Step 1: Login to get fresh token
        console.log('🔐 Logging in...');
        const loginResponse = await axios.post(`${BASE_URL}/api/auth/login`, {
            email: LOGIN_EMAIL,
            password: LOGIN_PASSWORD
        });
        
        if (loginResponse.data && loginResponse.data.token) {
            authToken = loginResponse.data.token;
            console.log('✅ Login successful');
            console.log('👤 User:', loginResponse.data.user.name);
            console.log('🔑 Role:', loginResponse.data.user.role);
            console.log('🏢 Department:', loginResponse.data.user.department);
        } else {
            console.log('❌ Login failed');
            return;
        }
        
        const headers = {
            'Authorization': `Bearer ${authToken}`,
            'Content-Type': 'application/json'
        };
        
        // Step 2: Get existing departments
        console.log('\n📋 Getting available departments...');
        const deptResponse = await axios.get(`${BASE_URL}/api/university/departments`, {
            headers: headers
        });
        
        if (deptResponse.data.success && deptResponse.data.departments.length > 0) {
            const departments = deptResponse.data.departments;
            console.log(`✅ Found ${departments.length} departments`);
            
            // Use the first department for testing
            const testDepartment = departments[0].name;
            console.log(`🏢 Using department: ${testDepartment}`);
            
            // Step 3: Test budget creation with correct format
            console.log('\n💰 Creating budget...');
            
            const budgetData = {
                department: testDepartment,
                budgetPeriod: "monthly",
                period: {
                    start: "2025-01-01T00:00:00.000Z",
                    end: "2025-01-31T23:59:59.999Z",
                    month: 1,
                    year: 2025
                },
                allocations: {
                    premium: 2000,
                    costOptimized: 2000,
                    emergency: 1000,
                    total: 5000
                },
                limits: {
                    dailyAPILimit: 100,
                    monthlyAPILimit: 3100
                },
                alerts: {
                    lowBudgetThreshold: 500,
                    highUsageThreshold: 80
                }
            };
            
            console.log('📄 Budget data:', JSON.stringify(budgetData, null, 2));
            
            const createResponse = await axios.post(`${BASE_URL}/api/university/budget`, budgetData, {
                headers: headers
            });
            
            console.log('✅ Budget creation response:');
            console.log(`   Status: ${createResponse.status}`);
            console.log(`   Success: ${createResponse.data.success}`);
            console.log(`   Message: ${createResponse.data.message}`);
            
            if (createResponse.data.budget) {
                console.log(`   Budget ID: ${createResponse.data.budget._id}`);
                console.log(`   Department: ${createResponse.data.budget.department}`);
                console.log(`   Total: $${createResponse.data.budget.allocations.total}`);
                console.log(`   Status: ${createResponse.data.budget.status}`);
            }
            
        } else {
            console.log('❌ No departments found');
        }
        
    } catch (error) {
        console.log('❌ Test failed:');
        if (error.response) {
            console.log(`   Status: ${error.response.status}`);
            console.log(`   Error: ${error.response.data.message || error.response.data.error}`);
            if (error.response.data.details) {
                console.log(`   Details: ${error.response.data.details}`);
            }
        } else {
            console.log(`   Error: ${error.message}`);
        }
    }
}

// Run the test
testBudgetCreationWithFreshLogin();