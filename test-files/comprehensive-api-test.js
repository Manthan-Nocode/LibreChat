/**
 * Comprehensive API Testing Script for LibreChat University System
 * This script tests all major endpoints and generates a detailed report
 */

const axios = require('axios');
const fs = require('fs');
const path = require('path');

const BASE_URL = 'http://localhost:3080/api';

// Test results storage
const testResults = {
    timestamp: new Date().toISOString(),
    summary: {
        total: 0,
        passed: 0,
        failed: 0,
        skipped: 0
    },
    tests: []
};

// Test categories
const testCategories = {
    authentication: [
        {
            name: 'Login Validation - Short Password',
            method: 'POST',
            endpoint: '/auth/login',
            data: { email: 'test@example.com', password: '123' },
            expected: 'password: String must contain at least 8 character(s)',
            description: 'Test password length validation'
        },
        {
            name: 'Login Validation - Email Not Found',
            method: 'POST', 
            endpoint: '/auth/login',
            data: { email: 'nonexistent@example.com', password: 'password123' },
            expected: 'Email does not exist.',
            description: 'Test email existence validation'
        }
    ],
    coreEndpoints: [
        {
            name: 'Models Endpoint (No Auth)',
            method: 'GET',
            endpoint: '/models',
            expected: 'Unauthorized',
            description: 'Test that models endpoint requires authentication'
        },
        {
            name: 'Endpoints List (No Auth)',
            method: 'GET',
            endpoint: '/endpoints',
            expected: 'Unauthorized',
            description: 'Test that endpoints list requires authentication'
        },
        {
            name: 'User Info (No Auth)',
            method: 'GET',
            endpoint: '/user',
            expected: 'Unauthorized',
            description: 'Test that user info requires authentication'
        }
    ],
    universitySystem: [
        {
            name: 'University Health (No Auth)',
            method: 'GET',
            endpoint: '/university/health',
            expected: 'Unauthorized',
            description: 'Test that university health requires authentication'
        }
    ]
};

/**
 * Execute a single test
 */
async function executeTest(test) {
    try {
        const config = {
            method: test.method.toLowerCase(),
            url: `${BASE_URL}${test.endpoint}`,
            headers: {
                'Content-Type': 'application/json'
            }
        };

        if (test.data) {
            config.data = test.data;
        }

        const response = await axios(config);
        
        return {
            name: test.name,
            description: test.description,
            status: response.status,
            expected: test.expected,
            actual: response.data,
            passed: typeof test.expected === 'string' 
                ? (response.data.message === test.expected || 
                   response.data === test.expected ||
                   response.data.error === test.expected)
                : (response.status === test.expected),
            responseTime: response.headers['request-duration'] || 'N/A'
        };
    } catch (error) {
        if (error.response) {
            return {
                name: test.name,
                description: test.description,
                status: error.response.status,
                expected: test.expected,
                actual: error.response.data,
                passed: typeof test.expected === 'string' 
                    ? (error.response.data.message === test.expected || 
                       error.response.data === test.expected ||
                       error.response.data.error === test.expected)
                    : (error.response.status === test.expected),
                responseTime: error.response.headers['request-duration'] || 'N/A'
            };
        } else {
            return {
                name: test.name,
                description: test.description,
                status: 'NETWORK_ERROR',
                expected: test.expected,
                actual: { error: error.message },
                passed: false,
                responseTime: 'N/A'
            };
        }
    }
}

/**
 * Run all tests in a category
 */
async function runTestCategory(categoryName, tests) {
    console.log(`\n🧪 Running ${categoryName} tests...`);
    console.log('='.repeat(50));
    
    const results = [];
    
    for (const test of tests) {
        console.log(`Testing: ${test.name}`);
        const result = await executeTest(test);
        results.push(result);
        
        // Update summary
        testResults.summary.total++;
        if (result.passed) {
            testResults.summary.passed++;
            console.log(`✅ PASSED - ${test.name}`);
        } else {
            testResults.summary.failed++;
            console.log(`❌ FAILED - ${test.name}`);
            console.log(`   Expected: ${JSON.stringify(test.expected)}`);
            console.log(`   Actual: ${JSON.stringify(result.actual)}`);
        }
        
        console.log(`   Response Time: ${result.responseTime}ms`);
        console.log(`   Status: ${result.status}`);
        console.log('');
    }
    
    return results;
}

/**
 * Generate HTML report
 */
function generateHTMLReport() {
    const html = `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>LibreChat University API Test Report</title>
    <style>
        body {
            font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
            margin: 0;
            padding: 20px;
            background-color: #f5f5f5;
        }
        .container {
            max-width: 1200px;
            margin: 0 auto;
            background: white;
            border-radius: 8px;
            box-shadow: 0 2px 10px rgba(0,0,0,0.1);
            padding: 30px;
        }
        h1 {
            color: #333;
            text-align: center;
            margin-bottom: 30px;
        }
        .summary {
            background: #f8f9fa;
            padding: 20px;
            border-radius: 8px;
            margin-bottom: 30px;
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
            gap: 20px;
        }
        .summary-item {
            text-align: center;
            padding: 15px;
            border-radius: 6px;
        }
        .summary-item.total {
            background: #e9ecef;
        }
        .summary-item.passed {
            background: #d4edda;
            color: #155724;
        }
        .summary-item.failed {
            background: #f8d7da;
            color: #721c24;
        }
        .test-category {
            margin-bottom: 30px;
        }
        .category-title {
            background: #007bff;
            color: white;
            padding: 15px;
            border-radius: 6px;
            margin-bottom: 15px;
        }
        .test-item {
            border: 1px solid #dee2e6;
            border-radius: 6px;
            margin-bottom: 10px;
            overflow: hidden;
        }
        .test-header {
            padding: 15px;
            background: #f8f9fa;
            display: flex;
            justify-content: space-between;
            align-items: center;
        }
        .test-name {
            font-weight: bold;
            flex: 1;
        }
        .test-status {
            padding: 5px 15px;
            border-radius: 20px;
            font-size: 12px;
            font-weight: bold;
        }
        .status-passed {
            background: #28a745;
            color: white;
        }
        .status-failed {
            background: #dc3545;
            color: white;
        }
        .test-details {
            padding: 15px;
            background: white;
            display: none;
        }
        .test-item.expanded .test-details {
            display: block;
        }
        .test-description {
            color: #666;
            margin-bottom: 10px;
        }
        .test-expected, .test-actual {
            margin-bottom: 10px;
        }
        .test-expected {
            color: #28a745;
        }
        .test-actual {
            color: #dc3545;
        }
        .timestamp {
            text-align: center;
            color: #666;
            margin-bottom: 20px;
        }
        .expand-btn {
            background: none;
            border: none;
            color: #007bff;
            cursor: pointer;
            font-size: 12px;
        }
    </style>
</head>
<body>
    <div class="container">
        <h1>🧪 LibreChat University API Test Report</h1>
        <div class="timestamp">Generated on: ${new Date(testResults.timestamp).toLocaleString()}</div>
        
        <div class="summary">
            <div class="summary-item total">
                <div style="font-size: 24px; font-weight: bold;">${testResults.summary.total}</div>
                <div>Total Tests</div>
            </div>
            <div class="summary-item passed">
                <div style="font-size: 24px; font-weight: bold;">${testResults.summary.passed}</div>
                <div>Passed</div>
            </div>
            <div class="summary-item failed">
                <div style="font-size: 24px; font-weight: bold;">${testResults.summary.failed}</div>
                <div>Failed</div>
            </div>
            <div class="summary-item" style="background: ${testResults.summary.failed === 0 ? '#d4edda' : '#f8d7da'}; color: ${testResults.summary.failed === 0 ? '#155724' : '#721c24'};">
                <div style="font-size: 24px; font-weight: bold;">${testResults.summary.failed === 0 ? '✅' : '⚠️'}</div>
                <div>Overall Status</div>
            </div>
        </div>

        <div class="test-results">
            ${Object.entries(testResults.tests).map(([category, tests]) => `
                <div class="test-category">
                    <div class="category-title">${category.charAt(0).toUpperCase() + category.slice(1)} Tests</div>
                    ${tests.map((test, index) => `
                        <div class="test-item" id="test-${category}-${index}">
                            <div class="test-header">
                                <div class="test-name">${test.name}</div>
                                <div class="test-status ${test.passed ? 'status-passed' : 'status-failed'}">
                                    ${test.passed ? 'PASSED' : 'FAILED'}
                                </div>
                                <button class="expand-btn" onclick="toggleDetails('${category}-${index}')">Details ▼</button>
                            </div>
                            <div class="test-details">
                                <div class="test-description">${test.description}</div>
                                <div class="test-expected"><strong>Expected:</strong> ${JSON.stringify(test.expected)}</div>
                                <div class="test-actual"><strong>Actual:</strong> ${JSON.stringify(test.actual)}</div>
                                <div><strong>Response Time:</strong> ${test.responseTime}ms</div>
                                <div><strong>Status Code:</strong> ${test.status}</div>
                            </div>
                        </div>
                    `).join('')}
                </div>
            `).join('')}
        </div>
    </div>

    <script>
        function toggleDetails(testId) {
            const element = document.getElementById('test-' + testId);
            const button = element.querySelector('.expand-btn');
            
            if (element.classList.contains('expanded')) {
                element.classList.remove('expanded');
                button.textContent = 'Details ▼';
            } else {
                element.classList.add('expanded');
                button.textContent = 'Details ▲';
            }
        }
    </script>
</body>
</html>
    `;
    
    return html;
}

/**
 * Main test runner
 */
async function runAllTests() {
    console.log('🚀 Starting LibreChat University API Tests');
    console.log('='.repeat(60));
    console.log(`Base URL: ${BASE_URL}`);
    console.log('='.repeat(60));
    
    // Run all test categories
    for (const [categoryName, tests] of Object.entries(testCategories)) {
        const results = await runTestCategory(categoryName, tests);
        testResults.tests[categoryName] = results;
    }
    
    // Generate reports
    console.log('\n📊 Test Summary:');
    console.log('='.repeat(30));
    console.log(`Total Tests: ${testResults.summary.total}`);
    console.log(`✅ Passed: ${testResults.summary.passed}`);
    console.log(`❌ Failed: ${testResults.summary.failed}`);
    console.log(`📊 Success Rate: ${((testResults.summary.passed / testResults.summary.total) * 100).toFixed(1)}%`);
    
    // Save HTML report
    const htmlReport = generateHTMLReport();
    const reportPath = path.join(__dirname, 'api-test-report.html');
    fs.writeFileSync(reportPath, htmlReport);
    console.log(`\n📄 HTML Report saved to: ${reportPath}`);
    
    // Save JSON report
    const jsonPath = path.join(__dirname, 'api-test-results.json');
    fs.writeFileSync(jsonPath, JSON.stringify(testResults, null, 2));
    console.log(`📄 JSON Report saved to: ${jsonPath}`);
    
    console.log('\n✅ Testing completed!');
    return testResults;
}

// Run tests if this is the main module
if (require.main === module) {
    runAllTests().catch(console.error);
}

module.exports = {
    runAllTests,
    executeTest,
    testCategories,
    generateHTMLReport
};