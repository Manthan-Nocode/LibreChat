const axios = require('axios');
const jwt = require('jsonwebtoken');
const { performance } = require('perf_hooks');
const fs = require('fs');

class APITester {
    constructor(baseUrl = 'http://localhost:3080') {
        this.baseUrl = baseUrl;
        this.testResults = [];
        this.tokens = {};
        this.performanceMetrics = [];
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

    generateToken(role = 'SUPER_ADMIN') {
        const payload = {
            id: '68a9a5f975c174d3a3d4c320',
            username: 'elena.rodriguez',
            provider: 'local',
            email: 'elena.rodriguez@extensionlabs.edu',
            role
        };
        return jwt.sign(payload, process.env.JWT_SECRET || 'your-secret-key', { expiresIn: '1h' });
    }

    generateTokens() {
        const roles = ['STUDENT', 'FACULTY', 'ADMIN', 'SUPER_ADMIN'];
        roles.forEach(role => {
            this.tokens[role] = this.generateToken(role);
        });
    }

    async measureRequest(requestFn, description) {
        const startTime = performance.now();
        const result = await requestFn();
        const endTime = performance.now();
        const responseTime = endTime - startTime;

        this.performanceMetrics.push({
            description,
            responseTime,
            status: result.status,
            timestamp: new Date().toISOString()
        });

        return { ...result, responseTime };
    }

    async testAuthenticationEndpoints() {
        console.log('\n🔐 Testing Authentication Endpoints...');

        this.generateTokens();

        const authTests = [
            {
                name: 'Valid Token Access',
                request: () => axios.get(`${this.baseUrl}/api/university/overview`, {
                    headers: { Authorization: `Bearer ${this.tokens.SUPER_ADMIN}` }
                })
            },
            {
                name: 'Invalid Token Access',
                request: () => axios.get(`${this.baseUrl}/api/university/overview`, {
                    headers: { Authorization: 'Bearer invalid-token-12345' }
                }),
                expectError: true
            },
            {
                name: 'Missing Token Access',
                request: () => axios.get(`${this.baseUrl}/api/university/overview`),
                expectError: true
            },
            {
                name: 'Expired Token Access',
                request: () => {
                    const expiredToken = jwt.sign({
                        id: '68a9a5f975c174d3a3d4c320',
                        username: 'elena.rodriguez',
                        provider: 'local',
                        email: 'elena.rodriguez@extensionlabs.edu',
                        role: 'SUPER_ADMIN'
                    }, process.env.JWT_SECRET || 'your-secret-key', { expiresIn: '-1h' });

                    return axios.get(`${this.baseUrl}/api/university/overview`, {
                        headers: { Authorization: `Bearer ${expiredToken}` }
                    });
                },
                expectError: true
            }
        ];

        for (const test of authTests) {
            try {
                const result = await this.measureRequest(test.request, test.name);

                if (test.expectError) {
                    this.logTest(`Auth - ${test.name}`, 'failed', {
                        message: 'Expected error but got success',
                        status: result.status
                    });
                } else {
                    this.logTest(`Auth - ${test.name}`, 'passed', {
                        message: 'Authentication successful',
                        status: result.status,
                        responseTime: `${result.responseTime.toFixed(2)}ms`
                    });
                }
            } catch (error) {
                if (test.expectError) {
                    this.logTest(`Auth - ${test.name}`, 'passed', {
                        message: 'Authentication properly rejected',
                        status: error.response?.status,
                        error: error.response?.data?.message
                    });
                } else {
                    this.logTest(`Auth - ${test.name}`, 'failed', {
                        message: 'Authentication failed unexpectedly',
                        error: error.response?.data?.message || error.message
                    });
                }
            }
        }
    }

    async testRoleBasedAccess() {
        console.log('\n👥 Testing Role-Based Access Control...');

        const endpoints = [
            { path: '/api/university/overview', method: 'GET' },
            { path: '/api/university/budget', method: 'GET' },
            { path: '/api/university/departments', method: 'GET' },
            { path: '/api/university/users', method: 'GET' },
            { path: '/api/university/analytics', method: 'GET' }
        ];

        const rolePermissions = {
            'STUDENT': ['/api/university/overview'],
            'FACULTY': ['/api/university/overview', '/api/university/budget'],
            'ADMIN': ['/api/university/overview', '/api/university/budget', '/api/university/departments', '/api/university/analytics'],
            'SUPER_ADMIN': endpoints.map(e => e.path)
        };

        for (const [role, allowedEndpoints] of Object.entries(rolePermissions)) {
            for (const endpoint of endpoints) {
                try {
                    const result = await this.measureRequest(
                        () => axios({
                            method: endpoint.method,
                            url: `${this.baseUrl}${endpoint.path}`,
                            headers: { Authorization: `Bearer ${this.tokens[role]}` }
                        }),
                        `Role Access - ${role} to ${endpoint.path}`
                    );

                    if (allowedEndpoints.includes(endpoint.path)) {
                        this.logTest(`Role Access - ${role} to ${endpoint.path}`, 'passed', {
                            message: 'Access granted as expected',
                            status: result.status,
                            responseTime: `${result.responseTime.toFixed(2)}ms`
                        });
                    } else {
                        this.logTest(`Role Access - ${role} to ${endpoint.path}`, 'failed', {
                            message: 'Access granted when it should be denied',
                            status: result.status
                        });
                    }
                } catch (error) {
                    if (!allowedEndpoints.includes(endpoint.path)) {
                        this.logTest(`Role Access - ${role} to ${endpoint.path}`, 'passed', {
                            message: 'Access denied as expected',
                            status: error.response?.status,
                            error: error.response?.data?.message
                        });
                    } else {
                        this.logTest(`Role Access - ${role} to ${endpoint.path}`, 'failed', {
                            message: 'Access denied when it should be granted',
                            error: error.response?.data?.message
                        });
                    }
                }
            }
        }
    }

    async testUniversityEndpoints() {
        console.log('\n🎓 Testing University-Specific Endpoints...');

        const universityTests = [
            {
                name: 'Get Overview Data',
                request: () => axios.get(`${this.baseUrl}/api/university/overview`, {
                    headers: { Authorization: `Bearer ${this.tokens.SUPER_ADMIN}` }
                })
            },
            {
                name: 'Get Budget Data',
                request: () => axios.get(`${this.baseUrl}/api/university/budget`, {
                    headers: { Authorization: `Bearer ${this.tokens.SUPER_ADMIN}` }
                })
            },
            {
                name: 'Get Departments',
                request: () => axios.get(`${this.baseUrl}/api/university/departments`, {
                    headers: { Authorization: `Bearer ${this.tokens.SUPER_ADMIN}` }
                })
            },
            {
                name: 'Get Users',
                request: () => axios.get(`${this.baseUrl}/api/university/users`, {
                    headers: { Authorization: `Bearer ${this.tokens.SUPER_ADMIN}` }
                })
            },
            {
                name: 'Get Analytics',
                request: () => axios.get(`${this.baseUrl}/api/university/analytics`, {
                    headers: { Authorization: `Bearer ${this.tokens.SUPER_ADMIN}` }
                })
            },
            {
                name: 'Get Quota Data',
                request: () => axios.get(`${this.baseUrl}/api/university/quota`, {
                    headers: { Authorization: `Bearer ${this.tokens.SUPER_ADMIN}` }
                })
            }
        ];

        for (const test of universityTests) {
            try {
                const result = await this.measureRequest(test.request, test.name);

                this.logTest(`University - ${test.name}`, 'passed', {
                    message: 'University endpoint successful',
                    status: result.status,
                    responseTime: `${result.responseTime.toFixed(2)}ms`,
                    dataSize: JSON.stringify(result.data).length
                });
            } catch (error) {
                this.logTest(`University - ${test.name}`, 'failed', {
                    message: 'University endpoint failed',
                    error: error.response?.data?.message || error.message,
                    status: error.response?.status
                });
            }
        }
    }

    async testBudgetEndpoints() {
        console.log('\n💰 Testing Budget Management Endpoints...');

        try {
            // Test budget retrieval
            const budgetResult = await this.measureRequest(
                () => axios.get(`${this.baseUrl}/api/university/budget`, {
                    headers: { Authorization: `Bearer ${this.tokens.SUPER_ADMIN}` }
                }),
                'Get Budget Data'
            );

            this.logTest('Budget - Get Budget Data', 'passed', {
                message: 'Budget data retrieved successfully',
                status: budgetResult.status,
                responseTime: `${budgetResult.responseTime.toFixed(2)}ms`
            });

            // Test budget update
            const updatePayload = {
                department: 'Computer Science',
                amount: 50000,
                description: 'Test budget allocation update'
            };

            const updateResult = await this.measureRequest(
                () => axios.post(`${this.baseUrl}/api/university/budget/update`, updatePayload, {
                    headers: { Authorization: `Bearer ${this.tokens.SUPER_ADMIN}` }
                }),
                'Update Budget Data'
            );

            this.logTest('Budget - Update Budget Data', 'passed', {
                message: 'Budget data updated successfully',
                status: updateResult.status,
                responseTime: `${updateResult.responseTime.toFixed(2)}ms`
            });

            // Test budget history
            const historyResult = await this.measureRequest(
                () => axios.get(`${this.baseUrl}/api/university/budget/history`, {
                    headers: { Authorization: `Bearer ${this.tokens.SUPER_ADMIN}` }
                }),
                'Get Budget History'
            );

            this.logTest('Budget - Get Budget History', 'passed', {
                message: 'Budget history retrieved successfully',
                status: historyResult.status,
                responseTime: `${historyResult.responseTime.toFixed(2)}ms`
            });

        } catch (error) {
            this.logTest('Budget Management', 'failed', {
                message: 'Budget management test failed',
                error: error.response?.data?.message || error.message
            });
        }
    }

    async testQuotaEndpoints() {
        console.log('\n📊 Testing Quota Management Endpoints...');

        try {
            // Test quota retrieval
            const quotaResult = await this.measureRequest(
                () => axios.get(`${this.baseUrl}/api/university/quota`, {
                    headers: { Authorization: `Bearer ${this.tokens.SUPER_ADMIN}` }
                }),
                'Get Quota Data'
            );

            this.logTest('Quota - Get Quota Data', 'passed', {
                message: 'Quota data retrieved successfully',
                status: quotaResult.status,
                responseTime: `${quotaResult.responseTime.toFixed(2)}ms`
            });

            // Test quota validation
            const validationPayload = {
                userId: '68a9a5f975c174d3a3d4c320',
                endpoint: '/api/chat',
                cost: 100,
                timestamp: Date.now()
            };

            const validationResult = await this.measureRequest(
                () => axios.post(`${this.baseUrl}/api/university/quota/validate`, validationPayload, {
                    headers: { Authorization: `Bearer ${this.tokens.SUPER_ADMIN}` }
                }),
                'Validate Quota'
            );

            this.logTest('Quota - Validate Quota', 'passed', {
                message: 'Quota validation successful',
                status: validationResult.status,
                responseTime: `${validationResult.responseTime.toFixed(2)}ms`,
                allowed: validationResult.data?.allowed
            });

            // Test quota update
            const updatePayload = {
                userId: '68a9a5f975c174d3a3d4c320',
                dailyLimit: 1000,
                monthlyLimit: 30000
            };

            const updateResult = await this.measureRequest(
                () => axios.post(`${this.baseUrl}/api/university/quota/update`, updatePayload, {
                    headers: { Authorization: `Bearer ${this.tokens.SUPER_ADMIN}` }
                }),
                'Update Quota'
            );

            this.logTest('Quota - Update Quota', 'passed', {
                message: 'Quota update successful',
                status: updateResult.status,
                responseTime: `${updateResult.responseTime.toFixed(2)}ms`
            });

        } catch (error) {
            this.logTest('Quota Management', 'failed', {
                message: 'Quota management test failed',
                error: error.response?.data?.message || error.message
            });
        }
    }

    async testErrorHandling() {
        console.log('\n🚨 Testing Error Handling...');

        const errorTests = [
            {
                name: 'Invalid Endpoint',
                request: () => axios.get(`${this.baseUrl}/api/university/invalid-endpoint`, {
                    headers: { Authorization: `Bearer ${this.tokens.SUPER_ADMIN}` }
                }),
                expectedStatus: 404
            },
            {
                name: 'Invalid Method',
                request: () => axios.patch(`${this.baseUrl}/api/university/overview`, {}, {
                    headers: { Authorization: `Bearer ${this.tokens.SUPER_ADMIN}` }
                }),
                expectedStatus: 405
            },
            {
                name: 'Malformed JSON',
                request: () => axios.post(`${this.baseUrl}/api/university/budget/update`, 'invalid-json', {
                    headers: {
                        Authorization: `Bearer ${this.tokens.SUPER_ADMIN}`,
                        'Content-Type': 'application/json'
                    }
                }),
                expectedStatus: 400
            },
            {
                name: 'Missing Required Fields',
                request: () => axios.post(`${this.baseUrl}/api/university/budget/update`, {
                    department: 'Test Department'
                    // Missing amount field
                }, {
                    headers: { Authorization: `Bearer ${this.tokens.SUPER_ADMIN}` }
                }),
                expectedStatus: 400
            }
        ];

        for (const test of errorTests) {
            try {
                const result = await this.measureRequest(test.request, test.name);

                this.logTest(`Error Handling - ${test.name}`, 'failed', {
                    message: 'Expected error but got success',
                    status: result.status
                });
            } catch (error) {
                if (error.response?.status === test.expectedStatus) {
                    this.logTest(`Error Handling - ${test.name}`, 'passed', {
                        message: 'Error handled correctly',
                        status: error.response.status,
                        error: error.response.data?.message
                    });
                } else {
                    this.logTest(`Error Handling - ${test.name}`, 'failed', {
                        message: 'Error status mismatch',
                        expected: test.expectedStatus,
                        received: error.response?.status,
                        error: error.response?.data?.message
                    });
                }
            }
        }
    }

    async testPerformance() {
        console.log('\n⚡ Testing Performance...');

        // Test sequential requests
        const sequentialTests = [
            () => axios.get(`${this.baseUrl}/api/university/overview`, {
                headers: { Authorization: `Bearer ${this.tokens.SUPER_ADMIN}` }
            }),
            () => axios.get(`${this.baseUrl}/api/university/budget`, {
                headers: { Authorization: `Bearer ${this.tokens.SUPER_ADMIN}` }
            }),
            () => axios.get(`${this.baseUrl}/api/university/departments`, {
                headers: { Authorization: `Bearer ${this.tokens.SUPER_ADMIN}` }
            })
        ];

        const sequentialStartTime = performance.now();
        for (const test of sequentialTests) {
            await test();
        }
        const sequentialEndTime = performance.now();
        const sequentialTime = sequentialEndTime - sequentialStartTime;

        this.logTest('Performance - Sequential Requests', 'passed', {
            message: `Sequential requests completed`,
            totalTime: `${sequentialTime.toFixed(2)}ms`,
            avgTime: `${(sequentialTime / sequentialTests.length).toFixed(2)}ms`
        });

        // Test concurrent requests
        const concurrentCount = 10;
        const concurrentRequests = Array(concurrentCount).fill(null).map(() =>
            axios.get(`${this.baseUrl}/api/university/overview`, {
                headers: { Authorization: `Bearer ${this.tokens.SUPER_ADMIN}` }
            })
        );

        const concurrentStartTime = performance.now();
        const concurrentResults = await Promise.allSettled(concurrentRequests);
        const concurrentEndTime = performance.now();
        const concurrentTime = concurrentEndTime - concurrentStartTime;

        const successfulRequests = concurrentResults.filter(r => r.status === 'fulfilled').length;
        const failedRequests = concurrentResults.filter(r => r.status === 'rejected').length;

        this.logTest('Performance - Concurrent Requests', 'passed', {
            message: `Concurrent requests processed`,
            totalTime: `${concurrentTime.toFixed(2)}ms`,
            successful: successfulRequests,
            failed: failedRequests,
            successRate: `${((successfulRequests / concurrentCount) * 100).toFixed(2)}%`
        });
    }

    async testRateLimiting() {
        console.log('\n🚦 Testing Rate Limiting...');

        const requestCount = 20;
        const requests = [];

        for (let i = 0; i < requestCount; i++) {
            requests.push(
                axios.get(`${this.baseUrl}/api/university/overview`, {
                    headers: { Authorization: `Bearer ${this.tokens.SUPER_ADMIN}` }
                })
            );
        }

        try {
            const results = await Promise.allSettled(requests);
            const successful = results.filter(r => r.status === 'fulfilled').length;
            const rateLimited = results.filter(r => r.status === 'rejected' && r.reason.response?.status === 429).length;

            this.logTest('Rate Limiting', 'passed', {
                message: 'Rate limiting test completed',
                successful,
                rateLimited,
                total: requestCount
            });
        } catch (error) {
            this.logTest('Rate Limiting', 'failed', {
                message: 'Rate limiting test failed',
                error: error.message
            });
        }
    }

    generateReport() {
        const passed = this.testResults.filter(r => r.status === 'passed').length;
        const failed = this.testResults.filter(r => r.status === 'failed').length;
        const total = this.testResults.length;

        console.log('\n📋 API Test Report Summary:');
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

        // Performance metrics
        if (this.performanceMetrics.length > 0) {
            console.log('\n⚡ Performance Metrics:');
            const avgResponseTime = this.performanceMetrics.reduce((sum, m) => sum + m.responseTime, 0) / this.performanceMetrics.length;
            const maxResponseTime = Math.max(...this.performanceMetrics.map(m => m.responseTime));
            const minResponseTime = Math.min(...this.performanceMetrics.map(m => m.responseTime));

            console.log(`Average Response Time: ${avgResponseTime.toFixed(2)}ms`);
            console.log(`Max Response Time: ${maxResponseTime.toFixed(2)}ms`);
            console.log(`Min Response Time: ${minResponseTime.toFixed(2)}ms`);
        }

        // Save detailed report
        const report = {
            timestamp: new Date().toISOString(),
            summary: { total, passed, failed, successRate: ((passed / total) * 100).toFixed(2) },
            performance: {
                averageResponseTime: this.performanceMetrics.length > 0 ?
                    this.performanceMetrics.reduce((sum, m) => sum + m.responseTime, 0) / this.performanceMetrics.length : 0,
                maxResponseTime: this.performanceMetrics.length > 0 ?
                    Math.max(...this.performanceMetrics.map(m => m.responseTime)) : 0,
                minResponseTime: this.performanceMetrics.length > 0 ?
                    Math.min(...this.performanceMetrics.map(m => m.responseTime)) : 0
            },
            results: this.testResults,
            metrics: this.performanceMetrics
        };

        fs.writeFileSync('api-test-report.json', JSON.stringify(report, null, 2));
        console.log('\n📄 Detailed report saved to: api-test-report.json');
    }

    async runAllTests() {
        console.log('🚀 Starting Comprehensive API Tests...');

        const tests = [
            this.testAuthenticationEndpoints.bind(this),
            this.testRoleBasedAccess.bind(this),
            this.testUniversityEndpoints.bind(this),
            this.testBudgetEndpoints.bind(this),
            this.testQuotaEndpoints.bind(this),
            this.testErrorHandling.bind(this),
            this.testPerformance.bind(this),
            this.testRateLimiting.bind(this)
        ];

        for (const test of tests) {
            await test();
            await new Promise(resolve => setTimeout(resolve, 500)); // Small delay between test suites
        }

        this.generateReport();
    }
}

// Run tests if called directly
if (require.main === module) {
    const tester = new APITester();
    tester.runAllTests().then(() => {
        console.log('\n✅ API test execution completed');
        process.exit(0);
    }).catch(error => {
        console.error('❌ API test execution failed:', error);
        process.exit(1);
    });
}

module.exports = APITester;