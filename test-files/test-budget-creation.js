const axios = require('axios');

const BASE_URL = 'http://localhost:3080';
const TOKEN = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpZCI6IjY4YTdiNjFkYjA3ZmU4MDM5MTQ2OWM0NyIsInVzZXJuYW1lIjoiIiwicHJvdmlkZXIiOiJsb2NhbCIsImVtYWlsIjoibWFudGhhbnRpd2FyaUB6b2hvbWFpbC5pbiIsInJvbGUiOiJTVVBFUl9BRE1JTiIsImlhdCI6MTc1NzcxNDAzMCwiZXhwIjoxNzU3NzE0OTMwfQ.GnYoaLCESgTtLZ1cLxvyJUh3v9H3IaIZLEfQCN-kW4k";

const headers = {
    'Authorization': `Bearer ${TOKEN}`,
    'Content-Type': 'application/json'
};

async function testBudgetCreation() {
    console.log('🧪 Testing Budget Creation\n');
    
    // First, get existing departments to use a valid one
    console.log('📋 Getting available departments...');
    try {
        const deptResponse = await axios.get(`${BASE_URL}/api/university/departments`, {
            headers: headers
        });
        
        if (deptResponse.data.success && deptResponse.data.departments.length > 0) {
            const departments = deptResponse.data.departments;
            console.log(`✅ Found ${departments.length} departments`);
            
            // Use the first department for testing
            const testDepartment = departments[0].name;
            console.log(`🏢 Using department: ${testDepartment}`);
            
            // Test budget creation with correct format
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
            }
            
        } else {
            console.log('❌ No departments found');
        }
        
    } catch (error) {
        console.log('❌ Budget creation failed:');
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
testBudgetCreation();