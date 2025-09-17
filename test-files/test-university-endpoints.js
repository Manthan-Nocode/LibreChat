const axios = require('axios');

const BASE_URL = 'http://localhost:3080';
const TOKEN = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpZCI6IjY4YTdiNjFkYjA3ZmU4MDM5MTQ2OWM0NyIsInVzZXJuYW1lIjoiIiwicHJvdmlkZXIiOiJsb2NhbCIsImVtYWlsIjoibWFudGhhbnRpd2FyaUB6b2hvbWFpbC5pbiIsInJvbGUiOiJTVVBFUl9BRE1JTiIsImlhdCI6MTc1NzcxNDAzMCwiZXhwIjoxNzU3NzE0OTMwfQ.GnYoaLCESgTtLZ1cLxvyJUh3v9H3IaIZLEfQCN-kW4k";

const headers = {
    'Authorization': `Bearer ${TOKEN}`,
    'Content-Type': 'application/json'
};

async function testEndpoints() {
    console.log('🧪 Testing University System Endpoints\n');
    
    const endpoints = [
        {
            name: 'University Health Check',
            method: 'GET',
            url: '/api/university/health'
        },
        {
            name: 'University Test',
            method: 'GET', 
            url: '/api/university/test'
        },
        {
            name: 'Get Departments',
            method: 'GET',
            url: '/api/university/departments'
        },
        {
            name: 'Get Budgets (CORRECT path)',
            method: 'GET',
            url: '/api/university/budget'
        },
        {
            name: 'Get Budgets (WRONG path)',
            method: 'GET',
            url: '/api/university/budgets'
        },
        {
            name: 'Get Users',
            method: 'GET',
            url: '/api/university/users'
        },
        {
            name: 'Get Admin Dashboard',
            method: 'GET',
            url: '/api/university/admin'
        }
    ];
    
    for (const endpoint of endpoints) {
        console.log(`🔍 Testing: ${endpoint.name}`);
        console.log(`   ${endpoint.method} ${endpoint.url}`);
        
        try {
            const response = await axios({
                method: endpoint.method,
                url: `${BASE_URL}${endpoint.url}`,
                headers: headers
            });
            
            console.log(`✅ Status: ${response.status}`);
            if (response.data.success !== undefined) {
                console.log(`   Success: ${response.data.success}`);
            }
            if (response.data.message) {
                console.log(`   Message: ${response.data.message}`);
            }
            if (response.data.departments) {
                console.log(`   Departments: ${response.data.departments.length}`);
            }
            if (response.data.budgets) {
                console.log(`   Budgets: ${response.data.budgets.length}`);
            }
            console.log('');
            
        } catch (error) {
            console.log(`❌ Status: ${error.response?.status || 'No response'}`);
            if (error.response?.data) {
                console.log(`   Error: ${error.response.data.message || error.response.data.error}`);
                if (error.response.data.path) {
                    console.log(`   Path: ${error.response.data.path}`);
                }
            } else {
                console.log(`   Error: ${error.message}`);
            }
            console.log('');
        }
    }
}

// Run the tests
testEndpoints();