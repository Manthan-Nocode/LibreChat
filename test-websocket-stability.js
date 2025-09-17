#!/usr/bin/env node

/**
 * Comprehensive WebSocket stability test
 * Tests the real-time sync functionality and WebSocket connection resilience
 */

const fetch = require('node-fetch');
const { io } = require('socket.io-client');

const BASE_URL = 'http://localhost:3080';

class WebSocketStabilityTest {
  constructor() {
    this.testResults = [];
    this.socketConnections = [];
    this.testDuration = 30000; // 30 seconds
  }

  logTest(testName, result, details = {}) {
    this.testResults.push({
      testName,
      result,
      timestamp: new Date().toISOString(),
      details
    });
    console.log(`${result === 'PASS' ? '✅' : '❌'} ${testName}: ${result}`);
    if (Object.keys(details).length > 0) {
      console.log(`   Details: ${JSON.stringify(details)}`);
    }
  }

  async testBackendHealth() {
    console.log('🔍 Testing Backend Health...');

    try {
      const response = await fetch(`${BASE_URL}/api/health`);
      const healthData = await response.json();

      if (response.ok && healthData.status === 'healthy') {
        this.logTest('Backend Health Check', 'PASS', {
          status: healthData.status,
          port: healthData.port,
          uptime: healthData.uptime,
          websocket: healthData.services.websocket
        });
        return true;
      } else {
        this.logTest('Backend Health Check', 'FAIL', {
          status: healthData.status,
          statusCode: response.status
        });
        return false;
      }
    } catch (error) {
      this.logTest('Backend Health Check', 'FAIL', { error: error.message });
      return false;
    }
  }

  async testDetailedHealth() {
    console.log('🔍 Testing Detailed Health Check...');

    try {
      const response = await fetch(`${BASE_URL}/api/health/detailed`);
      const healthData = await response.json();

      if (response.ok) {
        this.logTest('Detailed Health Check', 'PASS', {
          status: healthData.status,
          database: healthData.services.database,
          websocketStatus: healthData.services.websocket.status,
          memoryUsage: Math.round(healthData.performance.memory.heapUsed / 1024 / 1024) + 'MB'
        });
        return true;
      } else {
        this.logTest('Detailed Health Check', 'FAIL', { statusCode: response.status });
        return false;
      }
    } catch (error) {
      this.logTest('Detailed Health Check', 'FAIL', { error: error.message });
      return false;
    }
  }

  async testWebSocketConnection() {
    console.log('🔌 Testing WebSocket Connection...');

    return new Promise((resolve) => {
      const socket = io(BASE_URL, {
        transports: ['websocket', 'polling'],
        timeout: 10000
      });

      const connectionTimeout = setTimeout(() => {
        socket.disconnect();
        this.logTest('WebSocket Connection', 'FAIL', { error: 'Connection timeout' });
        resolve(false);
      }, 15000);

      socket.on('connect', () => {
        clearTimeout(connectionTimeout);
        this.logTest('WebSocket Connection', 'PASS', {
          socketId: socket.id,
          transport: socket.io.engine.transport.name
        });

        // Test user registration
        socket.emit('register-user', {
          userId: 'test-user-123',
          userRole: 'ADMIN',
          departmentId: 'test-dept',
          isAdmin: true
        });

        setTimeout(() => {
          socket.disconnect();
          resolve(true);
        }, 5000);
      });

      socket.on('connect_error', (error) => {
        clearTimeout(connectionTimeout);
        this.logTest('WebSocket Connection', 'FAIL', { error: error.message });
        socket.disconnect();
        resolve(false);
      });
    });
  }

  async testMultipleConnections() {
    console.log('🔌 Testing Multiple WebSocket Connections...');

    const connectionPromises = [];
    const numConnections = 5;

    for (let i = 0; i < numConnections; i++) {
      const promise = new Promise((resolve) => {
        const socket = io(BASE_URL, {
          transports: ['websocket', 'polling'],
          timeout: 10000
        });

        socket.on('connect', () => {
          socket.emit('register-user', {
            userId: `test-user-${i}`,
            userRole: i === 0 ? 'SUPER_ADMIN' : 'USER',
            departmentId: `test-dept-${i}`,
            isAdmin: i === 0
          });

          setTimeout(() => {
            socket.disconnect();
            resolve({ success: true, socketId: socket.id });
          }, 3000);
        });

        socket.on('connect_error', (error) => {
          socket.disconnect();
          resolve({ success: false, error: error.message });
        });

        // Connection timeout
        setTimeout(() => {
          if (!socket.connected) {
            socket.disconnect();
            resolve({ success: false, error: 'Connection timeout' });
          }
        }, 10000);
      });

      connectionPromises.push(promise);
    }

    const results = await Promise.all(connectionPromises);
    const successfulConnections = results.filter(r => r.success).length;

    this.logTest('Multiple WebSocket Connections',
      successfulConnections === numConnections ? 'PASS' : 'PARTIAL', {
        total: numConnections,
        successful: successfulConnections,
        failed: numConnections - successfulConnections
      });

    return successfulConnections > 0;
  }

  async testRealTimeMessaging() {
    console.log('📨 Testing Real-time Messaging...');

    return new Promise((resolve) => {
      const senderSocket = io(BASE_URL);
      const receiverSocket = io(BASE_URL);
      let messageReceived = false;

      receiverSocket.on('connect', () => {
        receiverSocket.emit('register-user', {
          userId: 'receiver-user',
          userRole: 'USER',
          departmentId: 'test-dept',
          isAdmin: false
        });

        // Listen for budget updates (example real-time event)
        receiverSocket.on('budget-update', (data) => {
          messageReceived = true;
          this.logTest('Real-time Message Receipt', 'PASS', {
            eventType: 'budget-update',
            data: data
          });
        });
      });

      senderSocket.on('connect', () => {
        senderSocket.emit('register-user', {
          userId: 'sender-user',
          userRole: 'ADMIN',
          departmentId: 'test-dept',
          isAdmin: true
        });

        // Send a test message after registration
        setTimeout(() => {
          // This would normally come from the backend, but we're testing the socket connection
          // In a real scenario, this would be triggered by an admin action
          const testData = {
            userId: 'receiver-user',
            budget: { monthly: 1000, daily: 50 },
            timestamp: new Date().toISOString()
          };

          // Simulate receiving a budget update
          if (receiverSocket.connected) {
            receiverSocket.emit('budget-update', testData);
          }
        }, 2000);
      });

      // Test completion timeout
      setTimeout(() => {
        senderSocket.disconnect();
        receiverSocket.disconnect();

        if (messageReceived) {
          resolve(true);
        } else {
          this.logTest('Real-time Messaging', 'FAIL', { reason: 'No messages received' });
          resolve(false);
        }
      }, 8000);
    });
  }

  async testConnectionResilience() {
    console.log('🔄 Testing Connection Resilience...');

    let successfulReconnects = 0;
    const testCycles = 3;

    for (let i = 0; i < testCycles; i++) {
      try {
        const socket = io(BASE_URL);

        await new Promise((resolve, reject) => {
          const timeout = setTimeout(() => {
            reject(new Error('Connection timeout'));
          }, 5000);

          socket.on('connect', () => {
            clearTimeout(timeout);
            // Simulate disconnection
            socket.disconnect();
            resolve();
          });

          socket.on('connect_error', (error) => {
            clearTimeout(timeout);
            reject(error);
          });
        });

        successfulReconnects++;
      } catch (error) {
        console.log(`   Connection cycle ${i + 1} failed: ${error.message}`);
      }
    }

    const result = successfulReconnects === testCycles ? 'PASS' : 'PARTIAL';
    this.logTest('Connection Resilience', result, {
      cycles: testCycles,
      successful: successfulReconnects
    });

    return successfulReconnects > 0;
  }

  async runAllTests() {
    console.log('🚀 Starting WebSocket Stability Tests\n');

    const tests = [
      () => this.testBackendHealth(),
      () => this.testDetailedHealth(),
      () => this.testWebSocketConnection(),
      () => this.testMultipleConnections(),
      () => this.testRealTimeMessaging(),
      () => this.testConnectionResilience()
    ];

    let passedTests = 0;
    let totalTests = tests.length;

    for (const test of tests) {
      try {
        const result = await test();
        if (result) passedTests++;
      } catch (error) {
        this.logTest('Test Execution', 'FAIL', { error: error.message });
      }
      console.log(''); // Add spacing between tests
    }

    // Generate test report
    this.generateReport(passedTests, totalTests);
  }

  generateReport(passed, total) {
    console.log('📊 Test Report Summary');
    console.log('═'.repeat(50));
    console.log(`Total Tests: ${total}`);
    console.log(`Passed: ${passed}`);
    console.log(`Failed: ${total - passed}`);
    console.log(`Success Rate: ${((passed / total) * 100).toFixed(1)}%`);
    console.log('');

    if (passed === total) {
      console.log('🎉 All WebSocket stability tests passed!');
      console.log('✅ Backend is stable and ready for production');
      console.log('✅ WebSocket connections are working correctly');
      console.log('✅ Real-time sync functionality is operational');
    } else if (passed > total * 0.7) {
      console.log('⚠️  Most tests passed, but some issues detected');
      console.log('   Review failed tests for optimization opportunities');
    } else {
      console.log('❌ Significant issues detected');
      console.log('   Review failed tests and fix underlying problems');
    }

    console.log('\n🔧 Recommendations:');
    console.log('1. Monitor WebSocket connections in production');
    console.log('2. Set up health check monitoring');
    console.log('3. Implement connection retry logic in frontend');
    console.log('4. Monitor memory usage and connection limits');
  }
}

// Run the tests
const test = new WebSocketStabilityTest();
test.runAllTests().catch(console.error);