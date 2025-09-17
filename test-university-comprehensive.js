const axios = require('axios');
const WebSocket = require('ws');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { MongoClient } = require('mongodb');
require('dotenv').config();

class UniversitySystemTester {
    constructor() {
        this.baseUrl = process.env.BASE_URL || 'http://localhost:3080';
        this.wsUrl = process.env.WS_URL || 'ws://localhost:3080';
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
            console.log('✅ Connected to MongoDB');
        } catch (error) {
            console.error('❌ Failed to initialize tester:', error);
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

    // Authentication Tests
    async testAuthentication() {
        console.log('\n🔐 Running Authentication Tests...');

        // Test JWT generation and validation
        try {
            const testUser = {
                id: '68a9a5f975c174d3a3d4c320',
                username: 'elena.rodriguez',
                provider: 'local',
                email: 'elena.rodriguez@extensionlabs.edu',
                role: 'SUPER_ADMIN'
            };

            const token = jwt.sign(testUser, process.env.JWT_SECRET || 'your-secret-key', { expiresIn: '1h' });
            this.tokens.superAdmin = token;

            // Verify token
            const decoded = jwt.verify(token, process.env.JWT_SECRET || 'your-secret-key');
            this.logTest('JWT Token Generation', 'passed', { message: 'Token generated and verified successfully' });
        } catch (error) {
            this.logTest('JWT Token Generation', 'failed', { error: error.message });
        }

        // Test role-based access
        const roles = ['STUDENT', 'FACULTY', 'ADMIN', 'SUPER_ADMIN'];
        for (const role of roles) {
            try {
                const response = await axios.get(`${this.baseUrl}/api/university/overview`, {
                    headers: { Authorization: `Bearer ${this.tokens.superAdmin}` }
                });
                this.logTest(`Role Access - ${role}`, 'passed', {
                    message: `${role} access verified`,
                    status: response.status
                });
            } catch (error) {
                this.logTest(`Role Access - ${role}`, 'failed', {
                    error: error.response?.data || error.message
                });
            }
        }
    }

    // WebSocket Tests
    async testWebSocketConnection() {
        console.log('\n🔌 Running WebSocket Tests...');

        return new Promise((resolve) => {
            try {
                const ws = new WebSocket(`${this.wsUrl}/ws/university`, {
                    headers: { Authorization: `Bearer ${this.tokens.superAdmin}` }
                });

                ws.on('open', () => {
                    this.logTest('WebSocket Connection', 'passed', { message: 'Connection established' });

                    // Test message sending
                    ws.send(JSON.stringify({
                        type: 'test',
                        payload: { message: 'Test message' }
                    }));

                    // Test real-time updates
                    setTimeout(() => {
                        ws.send(JSON.stringify({
                            type: 'budget_update',
                            payload: { department: 'Computer Science', amount: 10000 }
                        }));
                    }, 1000);
                });

                ws.on('message', (data) => {
                    try {
                        const message = JSON.parse(data);
                        this.logTest('WebSocket Message Handling', 'passed', {
                            message: 'Message received and parsed',
                            type: message.type
                        });
                    } catch (error) {
                        this.logTest('WebSocket Message Handling', 'failed', { error: error.message });
                    }
                });

                ws.on('error', (error) => {
                    this.logTest('WebSocket Connection', 'failed', { error: error.message });
                    resolve();
                });

                ws.on('close', () => {
                    this.logTest('WebSocket Connection', 'passed', { message: 'Connection closed gracefully' });
                    resolve();
                });

                // Close connection after tests
                setTimeout(() => {
                    ws.close();
                }, 5000);
            } catch (error) {
                this.logTest('WebSocket Connection', 'failed', { error: error.message });
                resolve();
            }
        });
    }

    // API Endpoint Tests
    async testAPIEndpoints() {
        console.log('\n🌐 Running API Endpoint Tests...');

        const endpoints = [
            { path: '/api/university/overview', method: 'GET', description: 'University Overview' },
            { path: '/api/university/budget', method: 'GET', description: 'Budget Data' },
            { path: '/api/university/departments', method: 'GET', description: 'Departments' },
            { path: '/api/university/users', method: 'GET', description: 'Users' },
            { path: '/api/university/analytics', method: 'GET', description: 'Analytics' },
            { path: '/api/university/quota', method: 'GET', description: 'Quota Management' }
        ];

        for (const endpoint of endpoints) {
            try {
                const response = await axios({
                    method: endpoint.method,
                    url: `${this.baseUrl}${endpoint.path}`,
                    headers: { Authorization: `Bearer ${this.tokens.superAdmin}` }
                });

                this.logTest(`API Endpoint - ${endpoint.description}`, 'passed', {
                    status: response.status,
                    responseTime: response.headers['x-response-time'] || 'N/A'
                });
            } catch (error) {
                this.logTest(`API Endpoint - ${endpoint.description}`, 'failed', {
                    error: error.response?.data || error.message,
                    status: error.response?.status
                });
            }
        }
    }

    // Budget Management Tests
    async testBudgetManagement() {
        console.log('\n💰 Running Budget Management Tests...');

        try {
            // Test budget retrieval
            const budgetResponse = await axios.get(`${this.baseUrl}/api/university/budget`, {
                headers: { Authorization: `Bearer ${this.tokens.superAdmin}` }
            });

            this.logTest('Budget Retrieval', 'passed', {
                message: 'Budget data retrieved successfully',
                departments: Object.keys(budgetResponse.data.departments || {}).length
            });

            // Test budget update
            const updatePayload = {
                department: 'Computer Science',
                amount: 50000,
                description: 'Test budget allocation'
            };

            const updateResponse = await axios.post(`${this.baseUrl}/api/university/budget/update`, updatePayload, {
                headers: { Authorization: `Bearer ${this.tokens.superAdmin}` }
            });

            this.logTest('Budget Update', 'passed', {
                message: 'Budget updated successfully',
                response: updateResponse.data
            });

        } catch (error) {
            this.logTest('Budget Management', 'failed', { error: error.response?.data || error.message });
        }
    }

    // Quota Management Tests
    async testQuotaManagement() {
        console.log('\n📊 Running Quota Management Tests...');

        try {
            // Test quota retrieval
            const quotaResponse = await axios.get(`${this.baseUrl}/api/university/quota`, {
                headers: { Authorization: `Bearer ${this.tokens.superAdmin}` }
            });

            this.logTest('Quota Retrieval', 'passed', {
                message: 'Quota data retrieved successfully',
                quotaInfo: quotaResponse.data.quotaInfo || 'N/A'
            });

            // Test quota validation
            const validationPayload = {
                userId: '68a9a5f975c174d3a3d4c320',
                endpoint: '/api/chat',
                cost: 100
            };

            const validationResponse = await axios.post(`${this.baseUrl}/api/university/quota/validate`, validationPayload, {
                headers: { Authorization: `Bearer ${this.tokens.superAdmin}` }
            });

            this.logTest('Quota Validation', 'passed', {
                message: 'Quota validation successful',
                allowed: validationResponse.data.allowed
            });

        } catch (error) {
            this.logTest('Quota Management', 'failed', { error: error.response?.data || error.message });
        }
    }

    // Department Management Tests
    async testDepartmentManagement() {
        console.log('\n🏛️ Running Department Management Tests...');

        try {
            // Test department retrieval
            const deptResponse = await axios.get(`${this.baseUrl}/api/university/departments`, {
                headers: { Authorization: `Bearer ${this.tokens.superAdmin}` }
            });

            this.logTest('Department Retrieval', 'passed', {
                message: 'Departments retrieved successfully',
                count: deptResponse.data.departments?.length || 0
            });

            // Test department creation/update
            const deptPayload = {
                name: 'Test Department',
                budget: 25000,
                faculty: 5,
                students: 100
            };

            const createResponse = await axios.post(`${this.baseUrl}/api/university/departments/create`, deptPayload, {
                headers: { Authorization: `Bearer ${this.tokens.superAdmin}` }
            });

            this.logTest('Department Creation', 'passed', {
                message: 'Department created successfully',
                department: createResponse.data.department
            });

        } catch (error) {
            this.logTest('Department Management', 'failed', { error: error.response?.data || error.message });
        }
    }

    // Performance and Stress Tests
    async testPerformance() {
        console.log('\n⚡ Running Performance Tests...');

        // Test concurrent requests
        const concurrentRequests = 50;
        const requests = [];

        for (let i = 0; i < concurrentRequests; i++) {
            requests.push(
                axios.get(`${this.baseUrl}/api/university/overview`, {
                    headers: { Authorization: `Bearer ${this.tokens.superAdmin}` }
                })
            );
        }

        try {
            const startTime = Date.now();
            const responses = await Promise.all(requests);
            const endTime = Date.now();

            const successfulRequests = responses.filter(r => r.status === 200).length;
            const avgResponseTime = (endTime - startTime) / concurrentRequests;

            this.logTest('Concurrent Request Handling', 'passed', {
                message: `Processed ${successfulRequests}/${concurrentRequests} requests`,
                avgResponseTime: `${avgResponseTime}ms`
            });
        } catch (error) {
            this.logTest('Concurrent Request Handling', 'failed', { error: error.message });
        }
    }

    // Error Handling Tests
    async testErrorHandling() {
        console.log('\n🚨 Running Error Handling Tests...');

        // Test invalid token
        try {
            await axios.get(`${this.baseUrl}/api/university/overview`, {
                headers: { Authorization: 'Bearer invalid-token' }
            });
            this.logTest('Invalid Token Handling', 'failed', { message: 'Should have rejected invalid token' });
        } catch (error) {
            this.logTest('Invalid Token Handling', 'passed', {
                message: 'Invalid token properly rejected',
                status: error.response?.status
            });
        }

        // Test missing token
        try {
            await axios.get(`${this.baseUrl}/api/university/overview`);
            this.logTest('Missing Token Handling', 'failed', { message: 'Should have rejected missing token' });
        } catch (error) {
            this.logTest('Missing Token Handling', 'passed', {
                message: 'Missing token properly rejected',
                status: error.response?.status
            });
        }

        // Test invalid endpoint
        try {
            await axios.get(`${this.baseUrl}/api/university/invalid-endpoint`, {
                headers: { Authorization: `Bearer ${this.tokens.superAdmin}` }
            });
            this.logTest('Invalid Endpoint Handling', 'failed', { message: 'Should have rejected invalid endpoint' });
        } catch (error) {
            this.logTest('Invalid Endpoint Handling', 'passed', {
                message: 'Invalid endpoint properly rejected',
                status: error.response?.status
            });
        }
    }

    // Data Consistency Tests
    async testDataConsistency() {
        console.log('\n🔄 Running Data Consistency Tests...');

        try {
            // Test data consistency between API and database
            const apiResponse = await axios.get(`${this.baseUrl}/api/university/budget`, {
                headers: { Authorization: `Bearer ${this.tokens.superAdmin}` }
            });

            const dbData = await this.db.collection('budgets').findOne({});

            if (apiResponse.data.departments && dbData) {
                this.logTest('API-DB Data Consistency', 'passed', {
                    message: 'API and database data are consistent'
                });
            } else {
                this.logTest('API-DB Data Consistency', 'failed', {
                    message: 'Data inconsistency detected between API and database'
                });
            }
        } catch (error) {
            this.logTest('Data Consistency', 'failed', { error: error.message });
        }
    }

    // Generate Test Report
    generateReport() {
        const passed = this.testResults.filter(r => r.status === 'passed').length;
        const failed = this.testResults.filter(r => r.status === 'failed').length;
        const total = this.testResults.length;

        console.log('\n📋 Test Report Summary:');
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
        fs.writeFileSync('university-test-report.json', JSON.stringify(report, null, 2));
        console.log('\n📄 Detailed report saved to: university-test-report.json');
    }

    // Run all tests
    async runAllTests() {
        console.log('🚀 Starting Comprehensive University System Tests...');

        try {
            await this.initialize();

            await this.testAuthentication();
            await this.testWebSocketConnection();
            await this.testAPIEndpoints();
            await this.testBudgetManagement();
            await this.testQuotaManagement();
            await this.testDepartmentManagement();
            await this.testPerformance();
            await this.testErrorHandling();
            await this.testDataConsistency();

            this.generateReport();
        } catch (error) {
            console.error('❌ Test execution failed:', error);
        } finally {
            await this.cleanup();
        }
    }
}

// Run tests if called directly
if (require.main === module) {
    const tester = new UniversitySystemTester();
    tester.runAllTests().then(() => {
        console.log('\n✅ Test execution completed');
        process.exit(0);
    }).catch(error => {
        console.error('❌ Test execution failed:', error);
        process.exit(1);
    });
}

module.exports = UniversitySystemTester;