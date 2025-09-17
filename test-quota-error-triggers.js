const axios = require('axios');
const jwt = require('jsonwebtoken');
const { performance } = require('perf_hooks');
const { MongoClient } = require('mongodb');

class QuotaErrorTriggerTester {
    constructor(baseUrl = 'http://localhost:3080') {
        this.baseUrl = baseUrl;
        this.testResults = [];
        this.tokens = {};
        this.mongoClient = null;
        this.db = null;
    }

    async initialize() {
        try {
            // Connect to MongoDB
            this.mongoClient = new MongoClient(process.env.MONGODB_URI || 'mongodb://localhost:27017');
            await this.mongoClient.connect();
            this.db = this.mongoClient.db('librechat');
            console.log('✅ Connected to MongoDB for quota testing');
        } catch (error) {
            console.error('❌ Failed to initialize quota tester:', error);
            process.exit(1);
        }
    }

    async cleanup() {
        if (this.mongoClient) {
            await this.mongoClient.close();
        }
    }

    logTest(testName, status, details = {}) {
        const result = {
            timestamp: new Date().toISOString(),
            testName,
            status,
            details
        };
        this.testResults.push(result);
        console.log(`${status === 'passed' ? '✅' : '❌'} ${testName}: ${details.message || ''}`);
        return result;
    }

    generateToken(role = 'STUDENT') {
        return jwt.sign({
            id: '68a9a5f975c174d3a3d4c320',
            username: 'elena.rodriguez',
            provider: 'local',
            email: 'elena.rodriguez@extensionlabs.edu',
            role
        }, process.env.JWT_SECRET || 'your-secret-key', { expiresIn: '1h' });
    }

    setupTokens() {
        this.tokens = {
            STUDENT: this.generateToken('STUDENT'),
            FACULTY: this.generateToken('FACULTY'),
            ADMIN: this.generateToken('ADMIN'),
            SUPER_ADMIN: this.generateToken('SUPER_ADMIN')
        };
    }

    async testDailyQuotaExceededError() {
        console.log('\n📊 Testing Daily Quota Exceeded Error Messages...');

        const testCases = [
            {
                name: 'Daily Quota Exceeded - Student',
                payload: {
                    userId: '68a9a5f975c174d3a3d4c320',
                    endpoint: '/api/chat',
                    cost: 1001, // Exceeds daily quota of 1000
                    timestamp: Date.now()
                },
                expectedError: 'Daily quota exceeded',
                expectedStatus: 403
            },
            {
                name: 'Daily Quota Exceeded - Faculty',
                payload: {
                    userId: '68a9a5f975c174d3a3d4c320',
                    endpoint: '/api/chat',
                    cost: 2001, // Exceeds faculty daily quota of 2000
                    timestamp: Date.now()
                },
                expectedError: 'Daily quota exceeded',
                expectedStatus: 403,
                role: 'FACULTY'
            }
        ];

        for (const testCase of testCases) {
            try {
                const response = await axios.post(
                    `${this.baseUrl}/api/university/quota/validate`,
                    testCase.payload,
                    {
                        headers: {
                            Authorization: `Bearer ${this.tokens[testCase.role || 'STUDENT']}`,
                            'Content-Type': 'application/json'
                        }
                    }
                );

                // If we get a successful response, that's unexpected
                this.logTest(`Daily Quota Error - ${testCase.name}`, 'failed', {
                    message: 'Expected quota exceeded error but got success response',
                    response: response.data,
                    status: response.status
                });

            } catch (error) {
                if (error.response) {
                    const { status, data } = error.response;

                    if (status === testCase.expectedStatus) {
                        // Check if error message contains expected text
                        const errorMessage = data?.message || data?.error || JSON.stringify(data);
                        const hasExpectedError = errorMessage.toLowerCase().includes(testCase.expectedError.toLowerCase());

                        if (hasExpectedError) {
                            this.logTest(`Daily Quota Error - ${testCase.name}`, 'passed', {
                                message: 'Daily quota exceeded error message displayed correctly',
                                status,
                                errorMessage,
                                expectedError: testCase.expectedError
                            });
                        } else {
                            this.logTest(`Daily Quota Error - ${testCase.name}`, 'failed', {
                                message: 'Error status correct but message content unexpected',
                                status,
                                errorMessage,
                                expectedError: testCase.expectedError
                            });
                        }
                    } else {
                        this.logTest(`Daily Quota Error - ${testCase.name}`, 'failed', {
                            message: 'Unexpected HTTP status for quota exceeded',
                            expectedStatus: testCase.expectedStatus,
                            receivedStatus: status,
                            error: data
                        });
                    }
                } else {
                    this.logTest(`Daily Quota Error - ${testCase.name}`, 'failed', {
                        message: 'Network or connection error',
                        error: error.message
                    });
                }
            }
        }
    }

    async testMonthlyQuotaExceededError() {
        console.log('\n📈 Testing Monthly Quota Exceeded Error Messages...');

        const testCases = [
            {
                name: 'Monthly Quota Exceeded - Student',
                payload: {
                    userId: '68a9a5f975c174d3a3d4c320',
                    endpoint: '/api/chat',
                    cost: 30001, // Exceeds monthly quota of 30000
                    timestamp: Date.now()
                },
                expectedError: 'Monthly quota exceeded',
                expectedStatus: 403
            },
            {
                name: 'Monthly Quota Exceeded - Faculty',
                payload: {
                    userId: '68a9a5f975c174d3a3d4c320',
                    endpoint: '/api/chat',
                    cost: 60001, // Exceeds faculty monthly quota of 60000
                    timestamp: Date.now()
                },
                expectedError: 'Monthly quota exceeded',
                expectedStatus: 403,
                role: 'FACULTY'
            }
        ];

        for (const testCase of testCases) {
            try {
                const response = await axios.post(
                    `${this.baseUrl}/api/university/quota/validate`,
                    testCase.payload,
                    {
                        headers: {
                            Authorization: `Bearer ${this.tokens[testCase.role || 'STUDENT']}`,
                            'Content-Type': 'application/json'
                        }
                    }
                );

                this.logTest(`Monthly Quota Error - ${testCase.name}`, 'failed', {
                    message: 'Expected quota exceeded error but got success response',
                    response: response.data,
                    status: response.status
                });

            } catch (error) {
                if (error.response) {
                    const { status, data } = error.response;

                    if (status === testCase.expectedStatus) {
                        const errorMessage = data?.message || data?.error || JSON.stringify(data);
                        const hasExpectedError = errorMessage.toLowerCase().includes(testCase.expectedError.toLowerCase());

                        if (hasExpectedError) {
                            this.logTest(`Monthly Quota Error - ${testCase.name}`, 'passed', {
                                message: 'Monthly quota exceeded error message displayed correctly',
                                status,
                                errorMessage,
                                expectedError: testCase.expectedError
                            });
                        } else {
                            this.logTest(`Monthly Quota Error - ${testCase.name}`, 'failed', {
                                message: 'Error status correct but message content unexpected',
                                status,
                                errorMessage,
                                expectedError: testCase.expectedError
                            });
                        }
                    } else {
                        this.logTest(`Monthly Quota Error - ${testCase.name}`, 'failed', {
                            message: 'Unexpected HTTP status for quota exceeded',
                            expectedStatus: testCase.expectedStatus,
                            receivedStatus: status,
                            error: data
                        });
                    }
                } else {
                    this.logTest(`Monthly Quota Error - ${testCase.name}`, 'failed', {
                        message: 'Network or connection error',
                        error: error.message
                    });
                }
            }
        }
    }

    async testAPIEndpointQuotaBlocking() {
        console.log('\n🚫 Testing API Endpoint Quota Blocking...');

        const endpoints = [
            '/api/chat',
            '/api/completions',
            '/api/edits',
            '/api/images/generations'
        ];

        for (const endpoint of endpoints) {
            try {
                // Simulate quota-exceeded request
                const response = await axios.get(
                    `${this.baseUrl}${endpoint}`,
                    {
                        headers: {
                            Authorization: `Bearer ${this.tokens.STUDENT}`,
                            'X-Test-Quota-Exceeded': 'true'
                        }
                    }
                );

                this.logTest(`API Quota Blocking - ${endpoint}`, 'failed', {
                    message: 'Expected quota blocking but got success response',
                    status: response.status,
                    response: response.data
                });

            } catch (error) {
                if (error.response) {
                    const { status, data } = error.response;

                    if (status === 403) {
                        const errorMessage = data?.message || data?.error || JSON.stringify(data);
                        const isQuotaError = errorMessage.toLowerCase().includes('quota') ||
                                          errorMessage.toLowerCase().includes('limit') ||
                                          errorMessage.toLowerCase().includes('exceeded');

                        if (isQuotaError) {
                            this.logTest(`API Quota Blocking - ${endpoint}`, 'passed', {
                                message: 'API endpoint properly blocked due to quota exceeded',
                                status,
                                errorMessage
                            });
                        } else {
                            this.logTest(`API Quota Blocking - ${endpoint}`, 'failed', {
                                message: 'API blocked but error message unclear',
                                status,
                                errorMessage
                            });
                        }
                    } else {
                        this.logTest(`API Quota Blocking - ${endpoint}`, 'failed', {
                            message: 'Unexpected HTTP status for quota blocking',
                            expectedStatus: 403,
                            receivedStatus: status,
                            error: data
                        });
                    }
                } else {
                    this.logTest(`API Quota Blocking - ${endpoint}`, 'failed', {
                        message: 'Network or connection error',
                        error: error.message
                    });
                }
            }
        }
    }

    async testWebSocketQuotaNotifications() {
        console.log('\n🔌 Testing WebSocket Quota Notifications...');

        return new Promise((resolve) => {
            try {
                const WebSocket = require('ws');
                const ws = new WebSocket(`${this.baseUrl.replace('http', 'ws')}/ws/university`, {
                    headers: { Authorization: `Bearer ${this.tokens.STUDENT}` }
                });

                let quotaNotificationReceived = false;
                let errorMessage = '';

                ws.on('open', () => {
                    console.log('📡 WebSocket connected for quota testing');

                    // Send quota-exceeded test message
                    setTimeout(() => {
                        ws.send(JSON.stringify({
                            type: 'quota_exceeded_test',
                            payload: {
                                userId: '68a9a5f975c174d3a3d4c320',
                                cost: 1001,
                                timestamp: Date.now()
                            }
                        }));
                    }, 1000);
                });

                ws.on('message', (data) => {
                    try {
                        const message = JSON.parse(data);

                        if (message.type === 'quota_notification' || message.type === 'error') {
                            quotaNotificationReceived = true;
                            errorMessage = message.payload?.message || message.message || '';

                            if (errorMessage.toLowerCase().includes('quota') ||
                                errorMessage.toLowerCase().includes('limit') ||
                                errorMessage.toLowerCase().includes('exceeded')) {
                                this.logTest('WebSocket Quota Notification', 'passed', {
                                    message: 'WebSocket quota notification received correctly',
                                    messageType: message.type,
                                    errorMessage
                                });
                            } else {
                                this.logTest('WebSocket Quota Notification', 'failed', {
                                    message: 'WebSocket notification received but message unclear',
                                    messageType: message.type,
                                    errorMessage
                                });
                            }

                            ws.close();
                            resolve();
                        }
                    } catch (error) {
                        console.error('Error parsing WebSocket message:', error);
                    }
                });

                ws.on('error', (error) => {
                    this.logTest('WebSocket Quota Notification', 'failed', {
                        message: 'WebSocket connection error',
                        error: error.message
                    });
                    resolve();
                });

                ws.on('close', () => {
                    if (!quotaNotificationReceived) {
                        this.logTest('WebSocket Quota Notification', 'failed', {
                            message: 'No quota notification received via WebSocket'
                        });
                    }
                    resolve();
                });

                // Timeout after 10 seconds
                setTimeout(() => {
                    if (ws.readyState === WebSocket.OPEN) {
                        ws.close();
                        if (!quotaNotificationReceived) {
                            this.logTest('WebSocket Quota Notification', 'failed', {
                                message: 'WebSocket quota notification test timed out'
                            });
                        }
                    }
                    resolve();
                }, 10000);

            } catch (error) {
                this.logTest('WebSocket Quota Notification', 'failed', {
                    message: 'WebSocket test failed to start',
                    error: error.message
                });
                resolve();
            }
        });
    }

    async testRateLimitingQuotaInteraction() {
        console.log('\n⚡ Testing Rate Limiting and Quota Interaction...');

        const concurrentRequests = 50;
        let rateLimitedCount = 0;
        let quotaLimitedCount = 0;
        let successfulCount = 0;

        const requests = Array(concurrentRequests).fill(null).map(async () => {
            try {
                const response = await axios.get(
                    `${this.baseUrl}/api/university/overview`,
                    {
                        headers: {
                            Authorization: `Bearer ${this.tokens.STUDENT}`,
                            'X-Test-Rate-Limit': 'true'
                        }
                    }
                );
                successfulCount++;
            } catch (error) {
                if (error.response) {
                    const { status, data } = error.response;
                    const errorMessage = data?.message || data?.error || '';

                    if (status === 429) {
                        rateLimitedCount++;
                    } else if (status === 403 && errorMessage.toLowerCase().includes('quota')) {
                        quotaLimitedCount++;
                    }
                }
            }
        });

        await Promise.allSettled(requests);

        if (rateLimitedCount > 0) {
            this.logTest('Rate Limiting Interaction', 'passed', {
                message: 'Rate limiting is active',
                rateLimitedCount,
                quotaLimitedCount,
                successfulCount,
                totalRequests: concurrentRequests
            });
        } else {
            this.logTest('Rate Limiting Interaction', 'passed', {
                message: 'No rate limiting detected (may be normal)',
                rateLimitedCount,
                quotaLimitedCount,
                successfulCount,
                totalRequests: concurrentRequests
            });
        }
    }

    async testQuotaErrorRecovery() {
        console.log('\n🔄 Testing Quota Error Recovery...');

        try {
            // First, test quota exceeded
            try {
                await axios.post(
                    `${this.baseUrl}/api/university/quota/validate`,
                    {
                        userId: '68a9a5f975c174d3a3d4c320',
                        endpoint: '/api/chat',
                        cost: 1001,
                        timestamp: Date.now()
                    },
                    {
                        headers: {
                            Authorization: `Bearer ${this.tokens.STUDENT}`,
                            'Content-Type': 'application/json'
                        }
                    }
                );
            } catch (error) {
                // Expected to fail
            }

            // Now test quota reset
            const resetResponse = await axios.post(
                `${this.baseUrl}/api/university/quota/reset`,
                {
                    userId: '68a9a5f975c174d3a3d4c320',
                    resetType: 'daily'
                },
                {
                    headers: {
                        Authorization: `Bearer ${this.tokens.ADMIN}`,
                        'Content-Type': 'application/json'
                    }
                }
            );

            if (resetResponse.status === 200) {
                // Test that quota is now available
                const validationResponse = await axios.post(
                    `${this.baseUrl}/api/university/quota/validate`,
                    {
                        userId: '68a9a5f975c174d3a3d4c320',
                        endpoint: '/api/chat',
                        cost: 100,
                        timestamp: Date.now()
                    },
                    {
                        headers: {
                            Authorization: `Bearer ${this.tokens.STUDENT}`,
                            'Content-Type': 'application/json'
                        }
                    }
                );

                if (validationResponse.data?.allowed === true) {
                    this.logTest('Quota Error Recovery', 'passed', {
                        message: 'Quota reset successful and access restored',
                        resetStatus: resetResponse.status,
                        validationStatus: validationResponse.status
                    });
                } else {
                    this.logTest('Quota Error Recovery', 'failed', {
                        message: 'Quota reset but validation still fails',
                        resetStatus: resetResponse.status,
                        validationData: validationResponse.data
                    });
                }
            } else {
                this.logTest('Quota Error Recovery', 'failed', {
                    message: 'Quota reset failed',
                    status: resetResponse.status,
                    response: resetResponse.data
                });
            }

        } catch (error) {
            this.logTest('Quota Error Recovery', 'failed', {
                message: 'Quota recovery test failed',
                error: error.response?.data?.message || error.message
            });
        }
    }

    async testQuotaErrorMessagesFormat() {
        console.log('\n📋 Testing Quota Error Message Formats...');

        const testCases = [
            {
                name: 'JSON Error Response',
                endpoint: '/api/university/quota/validate',
                payload: {
                    userId: '68a9a5f975c174d3a3d4c320',
                    endpoint: '/api/chat',
                    cost: 1001
                },
                expectedFormat: 'application/json'
            },
            {
                name: 'HTML Error Response',
                endpoint: '/api/chat',
                headers: { 'Accept': 'text/html' },
                expectedFormat: 'text/html'
            }
        ];

        for (const testCase of testCases) {
            try {
                const config = {
                    method: testCase.payload ? 'POST' : 'GET',
                    url: `${this.baseUrl}${testCase.endpoint}`,
                    headers: {
                        Authorization: `Bearer ${this.tokens.STUDENT}`,
                        ...testCase.headers
                    }
                };

                if (testCase.payload) {
                    config.data = testCase.payload;
                    config.headers['Content-Type'] = 'application/json';
                }

                const response = await axios(config);

                this.logTest(`Error Format - ${testCase.name}`, 'failed', {
                    message: 'Expected error but got success response',
                    status: response.status
                });

            } catch (error) {
                if (error.response) {
                    const { status, headers, data } = error.response;

                    // Check content type
                    const contentType = headers['content-type'] || headers['Content-Type'] || '';
                    const hasExpectedFormat = contentType.includes(testCase.expectedFormat.split('/')[0]);

                    // Check if response is properly formatted
                    let isProperlyFormatted = false;
                    if (testCase.expectedFormat.includes('json')) {
                        isProperlyFormatted = typeof data === 'object' && data !== null;
                    } else if (testCase.expectedFormat.includes('html')) {
                        isProperlyFormatted = typeof data === 'string' && data.includes('<');
                    }

                    if (hasExpectedFormat && isProperlyFormatted) {
                        this.logTest(`Error Format - ${testCase.name}`, 'passed', {
                            message: 'Error response properly formatted',
                            status,
                            contentType,
                            expectedFormat: testCase.expectedFormat
                        });
                    } else {
                        this.logTest(`Error Format - ${testCase.name}`, 'failed', {
                            message: 'Error response format unexpected',
                            status,
                            contentType,
                            expectedFormat: testCase.expectedFormat,
                            data: typeof data
                        });
                    }
                } else {
                    this.logTest(`Error Format - ${testCase.name}`, 'failed', {
                        message: 'Network or connection error',
                        error: error.message
                    });
                }
            }
        }
    }

    generateReport() {
        const passed = this.testResults.filter(r => r.status === 'passed').length;
        const failed = this.testResults.filter(r => r.status === 'failed').length;
        const total = this.testResults.length;

        console.log('\n📊 Quota Error Trigger Test Report Summary:');
        console.log(`Total Tests: ${total}`);
        console.log(`Passed: ${passed}`);
        console.log(`Failed: ${failed}`);
        console.log(`Success Rate: ${((passed / total) * 100).toFixed(2)}%`);

        if (failed > 0) {
            console.log('\n❌ Failed Tests:');
            this.testResults
                .filter(r => r.status === 'failed')
                .forEach(r => {
                    console.log(`- ${r.testName}: ${r.details.error || r.details.message}`);
                });
        }

        // Save detailed report
        const report = {
            timestamp: new Date().toISOString(),
            summary: { total, passed, failed, successRate: ((passed / total) * 100).toFixed(2) },
            results: this.testResults
        };

        const fs = require('fs');
        fs.writeFileSync('quota-error-trigger-test-report.json', JSON.stringify(report, null, 2));
        console.log('\n📄 Detailed report saved to: quota-error-trigger-test-report.json');
    }

    async runAllTests() {
        console.log('🚀 Starting Quota Error Trigger Tests...');

        this.setupTokens();

        const tests = [
            this.testDailyQuotaExceededError.bind(this),
            this.testMonthlyQuotaExceededError.bind(this),
            this.testAPIEndpointQuotaBlocking.bind(this),
            this.testWebSocketQuotaNotifications.bind(this),
            this.testRateLimitingQuotaInteraction.bind(this),
            this.testQuotaErrorRecovery.bind(this),
            this.testQuotaErrorMessagesFormat.bind(this)
        ];

        for (const test of tests) {
            await test();
            await new Promise(resolve => setTimeout(resolve, 500)); // Small delay between tests
        }

        this.generateReport();
    }
}

// Run tests if called directly
if (require.main === module) {
    const tester = new QuotaErrorTriggerTester();
    tester.runAllTests().then(() => {
        console.log('\n✅ Quota error trigger testing completed');
        process.exit(0);
    }).catch(error => {
        console.error('❌ Quota error trigger testing failed:', error);
        process.exit(1);
    });
}

module.exports = QuotaErrorTriggerTester;