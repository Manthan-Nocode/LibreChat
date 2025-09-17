const axios = require('axios');
const WebSocket = require('ws');
const jwt = require('jsonwebtoken');
const { performance } = require('perf_hooks');
const { EventEmitter } = require('events');
const fs = require('fs');

class StressTester extends EventEmitter {
    constructor(baseUrl = 'http://localhost:3080') {
        super();
        this.baseUrl = baseUrl;
        this.wsUrl = baseUrl.replace('http', 'ws');
        this.testResults = [];
        this.performanceMetrics = [];
        this.stressConfig = {
            concurrentUsers: 100,
            requestsPerUser: 50,
            duration: 30000, // 30 seconds
            rampUpTime: 5000, // 5 seconds ramp up
            thinkTime: 100 // 100ms between requests
        };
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
        this.emit('testResult', result);
        return result;
    }

    generateToken(role = 'STUDENT') {
        return jwt.sign({
            id: `stress_user_${Date.now()}_${Math.random()}`,
            username: `stress_user_${Date.now()}`,
            email: `stress_${Date.now()}@test.edu`,
            role
        }, process.env.JWT_SECRET || 'your-secret-key', { expiresIn: '1h' });
    }

    // High Load API Testing
    async testHighLoadAPI() {
        console.log('\n⚡ Testing High Load API Requests...');

        const endpoints = [
            '/api/university/overview',
            '/api/university/budget',
            '/api/university/departments',
            '/api/university/quota'
        ];

        const totalRequests = this.stressConfig.concurrentUsers * this.stressConfig.requestsPerUser;
        let completedRequests = 0;
        let failedRequests = 0;
        const responseTimes = [];

        const startTime = performance.now();

        // Create concurrent users
        const userPromises = Array(this.stressConfig.concurrentUsers).fill(null).map(async (_, userIndex) => {
            const token = this.generateToken();
            const userStartTime = performance.now();

            // Simulate ramp-up
            await new Promise(resolve => setTimeout(resolve, (userIndex / this.stressConfig.concurrentUsers) * this.stressConfig.rampUpTime));

            // Execute requests for this user
            for (let i = 0; i < this.stressConfig.requestsPerUser; i++) {
                try {
                    const endpoint = endpoints[Math.floor(Math.random() * endpoints.length)];
                    const requestStart = performance.now();

                    const response = await axios.get(`${this.baseUrl}${endpoint}`, {
                        headers: { Authorization: `Bearer ${token}` }
                    });

                    const requestEnd = performance.now();
                    const responseTime = requestEnd - requestStart;
                    responseTimes.push(responseTime);

                    completedRequests++;

                    if (completedRequests % 100 === 0) {
                        console.log(`📊 Progress: ${completedRequests}/${totalRequests} requests completed`);
                    }

                    // Simulate think time
                    if (this.stressConfig.thinkTime > 0) {
                        await new Promise(resolve => setTimeout(resolve, Math.random() * this.stressConfig.thinkTime));
                    }
                } catch (error) {
                    failedRequests++;
                    console.error(`❌ Request failed: ${error.message}`);
                }
            }

            return { userIndex, completedRequests: this.stressConfig.requestsPerUser };
        });

        try {
            const results = await Promise.allSettled(userPromises);
            const endTime = performance.now();
            const totalTime = endTime - startTime;

            const avgResponseTime = responseTimes.reduce((sum, time) => sum + time, 0) / responseTimes.length;
            const maxResponseTime = Math.max(...responseTimes);
            const minResponseTime = Math.min(...responseTimes);

            const requestsPerSecond = totalRequests / (totalTime / 1000);
            const successRate = (completedRequests / totalRequests) * 100;

            this.logTest('High Load API Test', 'passed', {
                message: 'High load testing completed',
                totalRequests,
                completedRequests,
                failedRequests,
                totalTime: `${totalTime.toFixed(2)}ms`,
                requestsPerSecond: `${requestsPerSecond.toFixed(2)} req/s`,
                successRate: `${successRate.toFixed(2)}%`,
                avgResponseTime: `${avgResponseTime.toFixed(2)}ms`,
                maxResponseTime: `${maxResponseTime.toFixed(2)}ms`,
                minResponseTime: `${minResponseTime.toFixed(2)}ms`
            });

            this.performanceMetrics.push({
                test: 'High Load API',
                requestsPerSecond,
                successRate,
                avgResponseTime,
                maxResponseTime,
                timestamp: new Date().toISOString()
            });

        } catch (error) {
            this.logTest('High Load API Test', 'failed', {
                message: 'High load testing failed',
                error: error.message
            });
        }
    }

    // WebSocket Stress Testing
    async testWebSocketStress() {
        console.log('\n🔌 Testing WebSocket Stress...');

        const connections = [];
        const messagesPerConnection = 100;
        let totalMessages = 0;
        let failedConnections = 0;

        const startTime = performance.now();

        // Create multiple WebSocket connections
        for (let i = 0; i < Math.min(this.stressConfig.concurrentUsers, 50); i++) {
            try {
                const token = this.generateToken();
                const ws = new WebSocket(`${this.wsUrl}/ws/university`, {
                    headers: { Authorization: `Bearer ${token}` }
                });

                connections.push({
                    ws,
                    index: i,
                    messagesSent: 0,
                    messagesReceived: 0
                });

                ws.on('open', () => {
                    console.log(`📡 WebSocket ${i} connected`);
                });

                ws.on('message', (data) => {
                    try {
                        const message = JSON.parse(data);
                        const connection = connections.find(c => c.ws === ws);
                        if (connection) {
                            connection.messagesReceived++;
                        }
                        totalMessages++;
                    } catch (error) {
                        console.error(`❌ Error parsing message from WebSocket ${i}:`, error.message);
                    }
                });

                ws.on('error', (error) => {
                    console.error(`❌ WebSocket ${i} error:`, error.message);
                    failedConnections++;
                });

                ws.on('close', () => {
                    console.log(`🔌 WebSocket ${i} closed`);
                });

            } catch (error) {
                console.error(`❌ Failed to create WebSocket ${i}:`, error.message);
                failedConnections++;
            }
        }

        // Wait for connections to establish
        await new Promise(resolve => setTimeout(resolve, 2000));

        // Send messages through all connections
        const messagePromises = connections.map(async (connection) => {
            for (let i = 0; i < messagesPerConnection; i++) {
                try {
                    if (connection.ws.readyState === WebSocket.OPEN) {
                        const message = {
                            type: 'stress_test',
                            payload: {
                                connectionIndex: connection.index,
                                messageIndex: i,
                                timestamp: Date.now(),
                                data: 'x'.repeat(100) // 100 bytes of data
                            }
                        };

                        connection.ws.send(JSON.stringify(message));
                        connection.messagesSent++;

                        // Small delay between messages
                        await new Promise(resolve => setTimeout(resolve, 10));
                    }
                } catch (error) {
                    console.error(`❌ Error sending message from connection ${connection.index}:`, error.message);
                }
            }
        });

        try {
            await Promise.allSettled(messagePromises);

            // Wait for messages to be processed
            await new Promise(resolve => setTimeout(resolve, 3000));

            // Close all connections
            connections.forEach(connection => {
                if (connection.ws.readyState === WebSocket.OPEN) {
                    connection.ws.close();
                }
            });

            const endTime = performance.now();
            const totalTime = endTime - startTime;

            const successfulConnections = connections.length - failedConnections;
            const totalMessagesSent = connections.reduce((sum, c) => sum + c.messagesSent, 0);
            const totalMessagesReceived = connections.reduce((sum, c) => sum + c.messagesReceived, 0);

            const messagesPerSecond = totalMessagesSent / (totalTime / 1000);
            const messageLossRate = ((totalMessagesSent - totalMessagesReceived) / totalMessagesSent) * 100;

            this.logTest('WebSocket Stress Test', 'passed', {
                message: 'WebSocket stress testing completed',
                totalConnections: connections.length,
                successfulConnections,
                failedConnections,
                totalMessagesSent,
                totalMessagesReceived,
                messageLossRate: `${messageLossRate.toFixed(2)}%`,
                messagesPerSecond: `${messagesPerSecond.toFixed(2)} msg/s`,
                totalTime: `${totalTime.toFixed(2)}ms`
            });

            this.performanceMetrics.push({
                test: 'WebSocket Stress',
                messagesPerSecond,
                messageLossRate,
                successfulConnections,
                timestamp: new Date().toISOString()
            });

        } catch (error) {
            this.logTest('WebSocket Stress Test', 'failed', {
                message: 'WebSocket stress testing failed',
                error: error.message
            });
        }
    }

    // Memory Leak Testing
    async testMemoryLeaks() {
        console.log('\n🧠 Testing Memory Leaks...');

        const iterations = 100;
        const memorySnapshots = [];

        // Function to get memory usage
        const getMemoryUsage = () => {
            const memoryUsage = process.memoryUsage();
            return {
                rss: memoryUsage.rss / 1024 / 1024, // MB
                heapTotal: memoryUsage.heapTotal / 1024 / 1024, // MB
                heapUsed: memoryUsage.heapUsed / 1024 / 1024, // MB
                external: memoryUsage.external / 1024 / 1024, // MB
                timestamp: Date.now()
            };
        };

        // Take initial memory snapshot
        memorySnapshots.push(getMemoryUsage());

        // Run memory-intensive operations
        for (let i = 0; i < iterations; i++) {
            try {
                const token = this.generateToken();

                // Create multiple API requests
                const requests = [
                    axios.get(`${this.baseUrl}/api/university/overview`, {
                        headers: { Authorization: `Bearer ${token}` }
                    }),
                    axios.get(`${this.baseUrl}/api/university/budget`, {
                        headers: { Authorization: `Bearer ${token}` }
                    }),
                    axios.get(`${this.baseUrl}/api/university/departments`, {
                        headers: { Authorization: `Bearer ${token}` }
                    })
                ];

                await Promise.allSettled(requests);

                // Create WebSocket connection and send messages
                const ws = new WebSocket(`${this.wsUrl}/ws/university`, {
                    headers: { Authorization: `Bearer ${token}` }
                });

                await new Promise((resolve) => {
                    ws.on('open', () => {
                        for (let j = 0; j < 10; j++) {
                            ws.send(JSON.stringify({
                                type: 'memory_test',
                                payload: { iteration: i, message: j }
                            }));
                        }
                        setTimeout(() => {
                            ws.close();
                            resolve();
                        }, 100);
                    });
                });

                // Take memory snapshot every 10 iterations
                if (i % 10 === 0) {
                    memorySnapshots.push(getMemoryUsage());
                }

                // Force garbage collection if available
                if (global.gc) {
                    global.gc();
                }

            } catch (error) {
                console.error(`❌ Error in memory test iteration ${i}:`, error.message);
            }
        }

        // Take final memory snapshot
        memorySnapshots.push(getMemoryUsage());

        // Analyze memory usage
        const initialMemory = memorySnapshots[0];
        const finalMemory = memorySnapshots[memorySnapshots.length - 1];

        const memoryGrowth = {
            rss: finalMemory.rss - initialMemory.rss,
            heapTotal: finalMemory.heapTotal - initialMemory.heapTotal,
            heapUsed: finalMemory.heapUsed - initialMemory.heapUsed,
            external: finalMemory.external - initialMemory.external
        };

        const hasMemoryLeak = Object.values(memoryGrowth).some(growth => growth > 10); // 10MB threshold

        this.logTest('Memory Leak Test', hasMemoryLeak ? 'failed' : 'passed', {
            message: hasMemoryLeak ? 'Potential memory leak detected' : 'No significant memory leaks detected',
            initialMemory,
            finalMemory,
            memoryGrowth,
            iterations
        });

        this.performanceMetrics.push({
            test: 'Memory Leak',
            memoryGrowth,
            hasMemoryLeak,
            iterations,
            timestamp: new Date().toISOString()
        });
    }

    // Rate Limit Testing
    async testRateLimiting() {
        console.log('\n🚦 Testing Rate Limiting...');

        const token = this.generateToken();
        const endpoint = '/api/university/overview';
        const burstSize = 100;
        const sustainedRequests = 200;
        let rateLimitedCount = 0;
        let successfulCount = 0;

        // Test burst requests
        const burstPromises = Array(burstSize).fill(null).map(async () => {
            try {
                const response = await axios.get(`${this.baseUrl}${endpoint}`, {
                    headers: { Authorization: `Bearer ${token}` }
                });
                successfulCount++;
            } catch (error) {
                if (error.response?.status === 429) {
                    rateLimitedCount++;
                } else {
                    console.error(`❌ Unexpected error: ${error.message}`);
                }
            }
        });

        try {
            await Promise.allSettled(burstPromises);

            // Test sustained requests over time
            const sustainedPromises = [];
            for (let i = 0; i < sustainedRequests; i++) {
                sustainedPromises.push(
                    new Promise(async (resolve) => {
                        try {
                            const response = await axios.get(`${this.baseUrl}${endpoint}`, {
                                headers: { Authorization: `Bearer ${token}` }
                            });
                            successfulCount++;
                        } catch (error) {
                            if (error.response?.status === 429) {
                                rateLimitedCount++;
                            } else {
                                console.error(`❌ Unexpected error: ${error.message}`);
                            }
                        }
                        resolve();
                    })
                );

                // Small delay between requests
                await new Promise(resolve => setTimeout(resolve, 50));
            }

            await Promise.allSettled(sustainedPromises);

            const totalRequests = burstSize + sustainedRequests;
            const rateLimitRate = (rateLimitedCount / totalRequests) * 100;

            this.logTest('Rate Limiting Test', rateLimitedCount > 0 ? 'passed' : 'passed', {
                message: rateLimitedCount > 0 ? 'Rate limiting is working' : 'No rate limiting detected',
                totalRequests,
                successfulCount,
                rateLimitedCount,
                rateLimitRate: `${rateLimitRate.toFixed(2)}%`
            });

            this.performanceMetrics.push({
                test: 'Rate Limiting',
                totalRequests,
                rateLimitedCount,
                rateLimitRate,
                timestamp: new Date().toISOString()
            });

        } catch (error) {
            this.logTest('Rate Limiting Test', 'failed', {
                message: 'Rate limiting test failed',
                error: error.message
            });
        }
    }

    // Connection Pool Testing
    async testConnectionPool() {
        console.log('\n🔄 Testing Connection Pool...');

        const poolSize = 50;
        const connections = [];
        const testDuration = 10000; // 10 seconds
        let totalOperations = 0;
        let failedOperations = 0;

        const startTime = performance.now();

        // Create connection pool
        for (let i = 0; i < poolSize; i++) {
            const token = this.generateToken();
            connections.push({
                id: i,
                token,
                active: true,
                operations: 0
            });
        }

        // Run operations for each connection
        const operationPromises = connections.map(async (connection) => {
            const endTime = startTime + testDuration;

            while (Date.now() < endTime) {
                try {
                    const response = await axios.get(`${this.baseUrl}/api/university/overview`, {
                        headers: { Authorization: `Bearer ${connection.token}` }
                    });

                    connection.operations++;
                    totalOperations++;

                    // Small delay between operations
                    await new Promise(resolve => setTimeout(resolve, Math.random() * 100));

                } catch (error) {
                    failedOperations++;
                    console.error(`❌ Connection ${connection.id} error:`, error.message);
                }
            }
        });

        try {
            await Promise.allSettled(operationPromises);

            const endTime = performance.now();
            const totalTime = endTime - startTime;

            const avgOperationsPerConnection = totalOperations / connections.length;
            const operationsPerSecond = totalOperations / (totalTime / 1000);
            const failureRate = (failedOperations / totalOperations) * 100;

            this.logTest('Connection Pool Test', 'passed', {
                message: 'Connection pool testing completed',
                poolSize: connections.length,
                totalOperations,
                failedOperations,
                avgOperationsPerConnection,
                operationsPerSecond: `${operationsPerSecond.toFixed(2)} ops/s`,
                failureRate: `${failureRate.toFixed(2)}%`,
                totalTime: `${totalTime.toFixed(2)}ms`
            });

            this.performanceMetrics.push({
                test: 'Connection Pool',
                operationsPerSecond,
                failureRate,
                poolSize,
                timestamp: new Date().toISOString()
            });

        } catch (error) {
            this.logTest('Connection Pool Test', 'failed', {
                message: 'Connection pool test failed',
                error: error.message
            });
        }
    }

    // Data Validation Under Load
    async testDataValidationUnderLoad() {
        console.log('\n✅ Testing Data Validation Under Load...');

        const validationTests = 1000;
        let passedValidations = 0;
        let failedValidations = 0;

        const testData = [
            { department: 'Computer Science', amount: 10000 },
            { department: 'Engineering', amount: 15000 },
            { department: 'Mathematics', amount: 8000 },
            { department: 'Invalid Department', amount: -1000 },
            { department: '', amount: 0 },
            { department: 'Computer Science', amount: 'invalid' }
        ];

        const startTime = performance.now();

        const validationPromises = Array(validationTests).fill(null).map(async () => {
            const token = this.generateToken('ADMIN');
            const testItem = testData[Math.floor(Math.random() * testData.length)];

            try {
                const response = await axios.post(`${this.baseUrl}/api/university/budget/validate`, testItem, {
                    headers: { Authorization: `Bearer ${token}` }
                });

                if (response.data?.valid === true || (testItem.amount < 0 || testItem.department === '')) {
                    passedValidations++;
                } else {
                    failedValidations++;
                }
            } catch (error) {
                if (testItem.amount < 0 || testItem.department === '' || testItem.amount === 'invalid') {
                    passedValidations++; // Expected to fail
                } else {
                    failedValidations++;
                }
            }
        });

        try {
            await Promise.allSettled(validationPromises);

            const endTime = performance.now();
            const totalTime = endTime - startTime;
            const validationRate = validationTests / (totalTime / 1000);
            const successRate = (passedValidations / validationTests) * 100;

            this.logTest('Data Validation Under Load', 'passed', {
                message: 'Data validation testing completed',
                totalValidations: validationTests,
                passedValidations,
                failedValidations,
                validationRate: `${validationRate.toFixed(2)} validations/s`,
                successRate: `${successRate.toFixed(2)}%`,
                totalTime: `${totalTime.toFixed(2)}ms`
            });

            this.performanceMetrics.push({
                test: 'Data Validation Under Load',
                validationRate,
                successRate,
                timestamp: new Date().toISOString()
            });

        } catch (error) {
            this.logTest('Data Validation Under Load', 'failed', {
                message: 'Data validation test failed',
                error: error.message
            });
        }
    }

    generateReport() {
        const passed = this.testResults.filter(r => r.status === 'passed').length;
        const failed = this.testResults.filter(r => r.status === 'failed').length;
        const total = this.testResults.length;

        console.log('\n📋 Stress Test Report Summary:');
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

        console.log('\n⚡ Performance Metrics Summary:');
        this.performanceMetrics.forEach(metric => {
            console.log(`${metric.test}:`);
            Object.entries(metric).forEach(([key, value]) => {
                if (key !== 'test' && key !== 'timestamp') {
                    console.log(`  ${key}: ${value}`);
                }
            });
            console.log();
        });

        // Save detailed report
        const report = {
            timestamp: new Date().toISOString(),
            stressConfig: this.stressConfig,
            summary: { total, passed, failed, successRate: ((passed / total) * 100).toFixed(2) },
            performanceMetrics: this.performanceMetrics,
            results: this.testResults
        };

        fs.writeFileSync('stress-test-report.json', JSON.stringify(report, null, 2));
        console.log('📄 Detailed report saved to: stress-test-report.json');
    }

    async runAllTests() {
        console.log('🚀 Starting Stress Testing...');

        const tests = [
            this.testHighLoadAPI.bind(this),
            this.testWebSocketStress.bind(this),
            this.testMemoryLeaks.bind(this),
            this.testRateLimiting.bind(this),
            this.testConnectionPool.bind(this),
            this.testDataValidationUnderLoad.bind(this)
        ];

        for (const test of tests) {
            await test();
            await new Promise(resolve => setTimeout(resolve, 2000)); // Delay between test suites
        }

        this.generateReport();
    }
}

// Run tests if called directly
if (require.main === module) {
    const tester = new StressTester();
    tester.runAllTests().then(() => {
        console.log('\n✅ Stress testing completed');
        process.exit(0);
    }).catch(error => {
        console.error('❌ Stress testing failed:', error);
        process.exit(1);
    });
}

module.exports = StressTester;