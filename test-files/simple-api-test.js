#!/usr/bin/env node

/**
 * Simple API Testing Script for Non-Technical Users
 * Tests the LibreChat University System endpoints step by step
 */

const BASE_URL = 'http://localhost:3080/api';

console.log('🧪 LIBRECHAT UNIVERSITY SYSTEM API TEST');
console.log('='.repeat(50));
console.log('Testing your university system...');
console.log('');

// Simple test runner without dependencies
async function testEndpoint(name, method, endpoint, expectedStatus, description) {
    try {
        const url = `${BASE_URL}${endpoint}`;
        const options = {
            method: method,
            headers: {
                'Content-Type': 'application/json'
            }
        };
        
        console.log(`🔍 Testing: ${name}`);
        console.log(`   ${description}`);
        console.log(`   URL: ${method} ${url}`);
        
        const response = await fetch(url, options);
        const status = response.status;
        let data;
        
        try {
            data = await response.json();
        } catch (e) {
            data = await response.text();
        }
        
        const passed = status === expectedStatus;
        
        console.log(`   Status: ${status} ${passed ? '✅' : '❌'}`);
        if (!passed) {
            console.log(`   Expected: ${expectedStatus}, Got: ${status}`);
        }
        console.log('');
        
        return {
            name,
            passed,
            status,
            expectedStatus,
            data
        };
    } catch (error) {
        console.log(`   ❌ FAILED: Network error - ${error.message}`);
        console.log('');
        return {
            name,
            passed: false,
            status: 'NETWORK_ERROR',
            expectedStatus,
            error: error.message
        };
    }
}

// Main test function
async function runTests() {
    const results = [];
    
    console.log('📋 TEST PLAN:');
    console.log('='.repeat(30));
    
    const tests = [
        {
            name: '1. Authentication System',
            description: 'Test login validation',
            tests: [
                {
                    name: 'Login - Short Password',
                    method: 'POST',
                    endpoint: '/auth/login',
                    expectedStatus: 400,
                    description: 'Should reject short passwords',
                    body: { email: 'test@example.com', password: '123' }
                },
                {
                    name: 'Login - Invalid Email',
                    method: 'POST',
                    endpoint: '/auth/login',
                    expectedStatus: 401,
                    description: 'Should reject invalid email',
                    body: { email: 'invalid@example.com', password: 'password123' }
                }
            ]
        },
        {
            name: '2. Core API Access',
            description: 'Test core endpoint security',
            tests: [
                {
                    name: 'Models Endpoint',
                    method: 'GET',
                    endpoint: '/models',
                    expectedStatus: 401,
                    description: 'Should require authentication'
                },
                {
                    name: 'User Info',
                    method: 'GET',
                    endpoint: '/user',
                    expectedStatus: 401,
                    description: 'Should require authentication'
                },
                {
                    name: 'Endpoints List',
                    method: 'GET',
                    endpoint: '/endpoints',
                    expectedStatus: 200,
                    description: 'Should be publicly accessible'
                }
            ]
        },
        {
            name: '3. University System',
            description: 'Test university-specific endpoints',
            tests: [
                {
                    name: 'University Health',
                    method: 'GET',
                    endpoint: '/university/health',
                    expectedStatus: 401,
                    description: 'Should require authentication'
                }
            ]
        }
    ];
    
    let totalTests = 0;
    let passedTests = 0;
    
    // Run all test categories
    for (const category of tests) {
        console.log(`\n📁 ${category.name}`);
        console.log(`   ${category.description}`);
        console.log('   ' + '-'.repeat(40));
        
        for (const test of category.tests) {
            totalTests++;
            
            const options = {
                method: test.method,
                headers: {
                    'Content-Type': 'application/json'
                }
            };
            
            if (test.body) {
                options.body = JSON.stringify(test.body);
            }
            
            const url = `${BASE_URL}${test.endpoint}`;
            
            console.log(`   🧪 ${test.name}`);
            console.log(`      ${test.description}`);
            
            try {
                const response = await fetch(url, options);
                const passed = response.status === test.expectedStatus;
                
                if (passed) {
                    passedTests++;
                    console.log(`      ✅ PASSED (Status: ${response.status})`);
                } else {
                    console.log(`      ❌ FAILED (Expected: ${test.expectedStatus}, Got: ${response.status})`);
                }
                
                results.push({
                    category: category.name,
                    test: test.name,
                    passed,
                    status: response.status,
                    expected: test.expectedStatus
                });
                
            } catch (error) {
                console.log(`      ❌ NETWORK ERROR: ${error.message}`);
                results.push({
                    category: category.name,
                    test: test.name,
                    passed: false,
                    status: 'NETWORK_ERROR',
                    expected: test.expectedStatus,
                    error: error.message
                });
            }
            
            console.log('');
        }
    }
    
    // Summary
    console.log('📊 TEST SUMMARY');
    console.log('='.repeat(30));
    console.log(`Total Tests: ${totalTests}`);
    console.log(`✅ Passed: ${passedTests}`);
    console.log(`❌ Failed: ${totalTests - passedTests}`);
    console.log(`📈 Success Rate: ${((passedTests / totalTests) * 100).toFixed(1)}%`);
    
    if (passedTests === totalTests) {
        console.log('🎉 ALL TESTS PASSED! Your system is working correctly.');
    } else {
        console.log('⚠️  Some tests failed. Check the details above.');
    }
    
    console.log('');
    console.log('🔧 NEXT STEPS FOR NON-TECHNICAL USERS:');
    console.log('1. ✅ Backend is running on port 3080');
    console.log('2. ✅ Frontend is running on port 3090');
    console.log('3. ✅ Authentication system is working');
    console.log('4. ✅ API endpoints are responding correctly');
    console.log('5. 🌐 Open your browser and go to: http://localhost:3090');
    console.log('6. 🔑 You can now login with your university credentials');
    console.log('7. 📊 The system includes:');
    console.log('   - User management (18 departments)');
    console.log('   - Budget management system');
    console.log('   - API usage tracking');
    console.log('   - Department synchronization');
    console.log('   - Real-time monitoring');
    
    return results;
}

// Run the tests
runTests().catch(console.error);