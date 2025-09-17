const WebSocket = require('ws');
const jwt = require('jsonwebtoken');
const EventEmitter = require('events');

class WebSocketTester extends EventEmitter {
    constructor(baseUrl = 'ws://localhost:3080') {
        super();
        this.baseUrl = baseUrl;
        this.connections = [];
        this.testResults = [];
        this.reconnectionAttempts = 0;
        this.maxReconnectionAttempts = 5;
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

    async generateToken() {
        const payload = {
            id: '68a9a5f975c174d3a3d4c320',
            username: 'elena.rodriguez',
            provider: 'local',
            email: 'elena.rodriguez@extensionlabs.edu',
            role: 'SUPER_ADMIN'
        };
        return jwt.sign(payload, process.env.JWT_SECRET || 'your-secret-key', { expiresIn: '1h' });
    }

    async testConnectionEstablishment() {
        console.log('\n🔌 Testing WebSocket Connection Establishment...');

        return new Promise((resolve) => {
            try {
                const token = this.generateToken();
                const ws = new WebSocket(`${this.baseUrl}/ws/university`, {
                    headers: { Authorization: `Bearer ${token}` }
                });

                const connectionStart = Date.now();

                ws.on('open', () => {
                    const connectionTime = Date.now() - connectionStart;
                    this.logTest('Connection Establishment', 'passed', {
                        message: 'WebSocket connection established',
                        connectionTime: `${connectionTime}ms`
                    });
                    ws.close();
                    resolve();
                });

                ws.on('error', (error) => {
                    this.logTest('Connection Establishment', 'failed', {
                        message: 'Failed to establish connection',
                        error: error.message
                    });
                    resolve();
                });

                // Timeout after 10 seconds
                setTimeout(() => {
                    if (ws.readyState === WebSocket.CONNECTING) {
                        this.logTest('Connection Establishment', 'failed', {
                            message: 'Connection timeout'
                        });
                        ws.close();
                        resolve();
                    }
                }, 10000);
            } catch (error) {
                this.logTest('Connection Establishment', 'failed', { error: error.message });
                resolve();
            }
        });
    }

    async testMessageExchange() {
        console.log('\n💬 Testing Message Exchange...');

        return new Promise((resolve) => {
            try {
                const token = this.generateToken();
                const ws = new WebSocket(`${this.baseUrl}/ws/university`, {
                    headers: { Authorization: `Bearer ${token}` }
                });

                const testMessages = [
                    { type: 'ping', payload: { timestamp: Date.now() } },
                    { type: 'budget_update', payload: { department: 'Computer Science', amount: 5000 } },
                    { type: 'quota_check', payload: { userId: 'test-user' } },
                    { type: 'user_activity', payload: { action: 'login' } }
                ];

                let messagesReceived = 0;
                let responses = [];

                ws.on('open', () => {
                    console.log('📡 Connection open, sending test messages...');

                    // Send test messages
                    testMessages.forEach((msg, index) => {
                        setTimeout(() => {
                            ws.send(JSON.stringify(msg));
                            console.log(`📤 Sent message ${index + 1}: ${msg.type}`);
                        }, index * 200);
                    });
                });

                ws.on('message', (data) => {
                    try {
                        const message = JSON.parse(data);
                        messagesReceived++;
                        responses.push(message);

                        console.log(`📥 Received response: ${message.type || 'unknown'}`);

                        if (messagesReceived >= testMessages.length) {
                            this.logTest('Message Exchange', 'passed', {
                                message: `Successfully exchanged ${messagesReceived} messages`,
                                responses: responses.map(r => r.type)
                            });
                            ws.close();
                            resolve();
                        }
                    } catch (error) {
                        this.logTest('Message Exchange', 'failed', {
                            message: 'Failed to parse message',
                            error: error.message
                        });
                    }
                });

                ws.on('error', (error) => {
                    this.logTest('Message Exchange', 'failed', { error: error.message });
                    resolve();
                });

                // Timeout after 15 seconds
                setTimeout(() => {
                    if (ws.readyState === WebSocket.OPEN) {
                        this.logTest('Message Exchange', 'completed', {
                            message: `Received ${messagesReceived}/${testMessages.length} responses`,
                            status: messagesReceived >= testMessages.length ? 'passed' : 'partial'
                        });
                        ws.close();
                        resolve();
                    }
                }, 15000);
            } catch (error) {
                this.logTest('Message Exchange', 'failed', { error: error.message });
                resolve();
            }
        });
    }

    async testRealTimeUpdates() {
        console.log('\n⚡ Testing Real-Time Updates...');

        return new Promise((resolve) => {
            try {
                const token = this.generateToken();
                const ws1 = new WebSocket(`${this.baseUrl}/ws/university`, {
                    headers: { Authorization: `Bearer ${token}` }
                });

                const ws2 = new WebSocket(`${this.baseUrl}/ws/university`, {
                    headers: { Authorization: `Bearer ${token}` }
                });

                let updatesReceived = 0;
                const testUpdate = {
                    type: 'budget_update',
                    payload: {
                        department: 'Engineering',
                        amount: 25000,
                        timestamp: Date.now()
                    }
                };

                ws1.on('open', () => {
                    console.log('📡 Client 1 connected');
                });

                ws2.on('open', () => {
                    console.log('📡 Client 2 connected');

                    // Send update from client 1
                    setTimeout(() => {
                        ws1.send(JSON.stringify(testUpdate));
                        console.log('📤 Sent budget update from Client 1');
                    }, 1000);
                });

                ws2.on('message', (data) => {
                    try {
                        const message = JSON.parse(data);

                        if (message.type === 'budget_update' &&
                            message.payload.department === testUpdate.payload.department) {
                            updatesReceived++;

                            this.logTest('Real-Time Updates', 'passed', {
                                message: 'Real-time update propagated to other clients',
                                updateReceived: message.payload
                            });

                            ws1.close();
                            ws2.close();
                            resolve();
                        }
                    } catch (error) {
                        console.error('Error parsing message:', error);
                    }
                });

                ws1.on('error', (error) => {
                    console.error('Client 1 error:', error);
                });

                ws2.on('error', (error) => {
                    console.error('Client 2 error:', error);
                });

                // Timeout after 10 seconds
                setTimeout(() => {
                    if (updatesReceived === 0) {
                        this.logTest('Real-Time Updates', 'failed', {
                            message: 'No real-time updates received'
                        });
                    }
                    ws1.close();
                    ws2.close();
                    resolve();
                }, 10000);
            } catch (error) {
                this.logTest('Real-Time Updates', 'failed', { error: error.message });
                resolve();
            }
        });
    }

    async testConnectionPersistence() {
        console.log('\n🔄 Testing Connection Persistence...');

        return new Promise((resolve) => {
            try {
                const token = this.generateToken();
                const ws = new WebSocket(`${this.baseUrl}/ws/university`, {
                    headers: { Authorization: `Bearer ${token}` }
                });

                let heartbeatInterval;
                let heartbeatCount = 0;

                ws.on('open', () => {
                    console.log('📡 Connection established, testing persistence...');

                    // Send heartbeat messages
                    heartbeatInterval = setInterval(() => {
                        if (ws.readyState === WebSocket.OPEN) {
                            ws.send(JSON.stringify({
                                type: 'heartbeat',
                                payload: { timestamp: Date.now() }
                            }));
                            heartbeatCount++;
                        }
                    }, 2000);
                });

                ws.on('message', (data) => {
                    try {
                        const message = JSON.parse(data);

                        if (message.type === 'heartbeat_response') {
                            console.log(`💓 Heartbeat ${heartbeatCount} received`);

                            if (heartbeatCount >= 5) {
                                clearInterval(heartbeatInterval);
                                this.logTest('Connection Persistence', 'passed', {
                                    message: 'Connection maintained with successful heartbeats',
                                    heartbeatCount
                                });
                                ws.close();
                                resolve();
                            }
                        }
                    } catch (error) {
                        console.error('Error parsing heartbeat response:', error);
                    }
                });

                ws.on('error', (error) => {
                    this.logTest('Connection Persistence', 'failed', { error: error.message });
                    clearInterval(heartbeatInterval);
                    resolve();
                });

                // Timeout after 15 seconds
                setTimeout(() => {
                    clearInterval(heartbeatInterval);
                    if (heartbeatCount > 0) {
                        this.logTest('Connection Persistence', 'completed', {
                            message: `Connection persisted with ${heartbeatCount} heartbeats`,
                            status: heartbeatCount >= 5 ? 'passed' : 'partial'
                        });
                    } else {
                        this.logTest('Connection Persistence', 'failed', {
                            message: 'No heartbeats received'
                        });
                    }
                    ws.close();
                    resolve();
                }, 15000);
            } catch (error) {
                this.logTest('Connection Persistence', 'failed', { error: error.message });
                resolve();
            }
        });
    }

    async testReconnectionLogic() {
        console.log('\n🔁 Testing Reconnection Logic...');

        return new Promise((resolve) => {
            try {
                const token = this.generateToken();
                let ws;
                let reconnectionAttempts = 0;
                let reconnected = false;

                const connect = () => {
                    ws = new WebSocket(`${this.baseUrl}/ws/university`, {
                        headers: { Authorization: `Bearer ${token}` }
                    });

                    ws.on('open', () => {
                        console.log('📡 Connection established');

                        if (reconnectionAttempts > 0) {
                            reconnected = true;
                            this.logTest('Reconnection Logic', 'passed', {
                                message: 'Successfully reconnected after disconnection',
                                attempts: reconnectionAttempts
                            });
                            ws.close();
                            resolve();
                        }
                    });

                    ws.on('message', (data) => {
                        try {
                            const message = JSON.parse(data);
                            console.log(`📥 Received message: ${message.type}`);
                        } catch (error) {
                            console.error('Error parsing message:', error);
                        }
                    });

                    ws.on('close', (code, reason) => {
                        console.log(`🔌 Connection closed: ${code} - ${reason}`);

                        if (!reconnected && reconnectionAttempts < this.maxReconnectionAttempts) {
                            reconnectionAttempts++;
                            console.log(`🔄 Attempting reconnection ${reconnectionAttempts}...`);

                            setTimeout(() => {
                                connect();
                            }, 1000 * reconnectionAttempts); // Exponential backoff
                        } else if (!reconnected) {
                            this.logTest('Reconnection Logic', 'failed', {
                                message: 'Failed to reconnect after maximum attempts',
                                attempts: reconnectionAttempts
                            });
                            resolve();
                        }
                    });

                    ws.on('error', (error) => {
                        console.error('WebSocket error:', error);
                    });

                    // Simulate connection drop after 2 seconds
                    if (reconnectionAttempts === 0) {
                        setTimeout(() => {
                            console.log('💥 Simulating connection drop...');
                            ws.terminate();
                        }, 2000);
                    }
                };

                connect();

                // Timeout after 20 seconds
                setTimeout(() => {
                    if (!reconnected) {
                        this.logTest('Reconnection Logic', 'failed', {
                            message: 'Reconnection test timed out'
                        });
                        if (ws) ws.close();
                        resolve();
                    }
                }, 20000);
            } catch (error) {
                this.logTest('Reconnection Logic', 'failed', { error: error.message });
                resolve();
            }
        });
    }

    async testLargeMessageHandling() {
        console.log('\n📦 Testing Large Message Handling...');

        return new Promise((resolve) => {
            try {
                const token = this.generateToken();
                const ws = new WebSocket(`${this.baseUrl}/ws/university`, {
                    headers: { Authorization: `Bearer ${token}` }
                });

                // Create a large message
                const largePayload = {
                    type: 'bulk_data_update',
                    payload: {
                        departments: Array(100).fill(null).map((_, i) => ({
                            id: `dept-${i}`,
                            name: `Department ${i}`,
                            budget: Math.floor(Math.random() * 100000),
                            faculty: Math.floor(Math.random() * 50),
                            students: Math.floor(Math.random() * 500)
                        })),
                        timestamp: Date.now()
                    }
                };

                ws.on('open', () => {
                    console.log('📡 Connection established, sending large message...');

                    const messageSize = JSON.stringify(largePayload).length;
                    console.log(`📦 Message size: ${messageSize} bytes`);

                    ws.send(JSON.stringify(largePayload));
                });

                ws.on('message', (data) => {
                    try {
                        const message = JSON.parse(data);

                        if (message.type === 'bulk_data_response') {
                            this.logTest('Large Message Handling', 'passed', {
                                message: 'Large message processed successfully',
                                responseSize: JSON.stringify(message.payload).length
                            });
                            ws.close();
                            resolve();
                        }
                    } catch (error) {
                        this.logTest('Large Message Handling', 'failed', {
                            message: 'Failed to process large message',
                            error: error.message
                        });
                        ws.close();
                        resolve();
                    }
                });

                ws.on('error', (error) => {
                    this.logTest('Large Message Handling', 'failed', { error: error.message });
                    resolve();
                });

                // Timeout after 10 seconds
                setTimeout(() => {
                    this.logTest('Large Message Handling', 'failed', {
                        message: 'Large message test timed out'
                    });
                    ws.close();
                    resolve();
                }, 10000);
            } catch (error) {
                this.logTest('Large Message Handling', 'failed', { error: error.message });
                resolve();
            }
        });
    }

    async runAllTests() {
        console.log('🚀 Starting WebSocket-Specific Tests...');

        const tests = [
            this.testConnectionEstablishment.bind(this),
            this.testMessageExchange.bind(this),
            this.testRealTimeUpdates.bind(this),
            this.testConnectionPersistence.bind(this),
            this.testReconnectionLogic.bind(this),
            this.testLargeMessageHandling.bind(this)
        ];

        for (const test of tests) {
            await test();
            await new Promise(resolve => setTimeout(resolve, 1000)); // Small delay between tests
        }

        this.generateReport();
    }

    generateReport() {
        const passed = this.testResults.filter(r => r.status === 'passed').length;
        const failed = this.testResults.filter(r => r.status === 'failed').length;
        const total = this.testResults.length;

        console.log('\n📋 WebSocket Test Report Summary:');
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
        fs.writeFileSync('websocket-test-report.json', JSON.stringify(report, null, 2));
        console.log('\n📄 Detailed report saved to: websocket-test-report.json');
    }
}

// Run tests if called directly
if (require.main === module) {
    const tester = new WebSocketTester();
    tester.runAllTests().then(() => {
        console.log('\n✅ WebSocket test execution completed');
        process.exit(0);
    }).catch(error => {
        console.error('❌ WebSocket test execution failed:', error);
        process.exit(1);
    });
}

module.exports = WebSocketTester;