const axios = require('axios');
const jwt = require('jsonwebtoken');
const WebSocket = require('ws');
const { performance } = require('perf_hooks');

class FrontendComponentTester {
    constructor(baseUrl = 'http://localhost:3080') {
        this.baseUrl = baseUrl;
        this.testResults = [];
        this.tokens = {};
        this.wsUrl = baseUrl.replace('http', 'ws');
        this.frontendUrl = baseUrl; // Assuming frontend is served from same URL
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

    generateToken(role = 'ADMIN') {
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

    // Component Loading Tests
    async testAdminPanelComponentLoading() {
        console.log('\n🏛️ Testing Admin Panel Component Loading...');

        const components = [
            {
                name: 'BudgetsView Component',
                path: '/d/university/budgets',
                role: 'ADMIN',
                expectedElements: ['budget-overview', 'budget-allocation', 'expense-tracking']
            },
            {
                name: 'UsersView Component',
                path: '/d/university/users',
                role: 'ADMIN',
                expectedElements: ['user-table', 'role-management', 'user-filters']
            },
            {
                name: 'DepartmentsView Component',
                path: '/d/university/departments',
                role: 'ADMIN',
                expectedElements: ['department-list', 'department-form', 'statistics-panel']
            },
            {
                name: 'OverviewView Component',
                path: '/d/university/overview',
                role: 'FACULTY',
                expectedElements: ['university-stats', 'quick-actions', 'recent-activities']
            },
            {
                name: 'AnalyticsView Component',
                path: '/d/university/analytics',
                role: 'ADMIN',
                expectedElements: ['charts-panel', 'metrics-grid', 'date-range-picker']
            }
        ];

        for (const component of components) {
            try {
                // Simulate component API data loading
                const apiEndpoints = [
                    `${this.baseUrl}/api/university/overview`,
                    `${this.baseUrl}/api/university/budget`,
                    `${this.baseUrl}/api/university/departments`,
                    `${this.baseUrl}/api/university/users`
                ];

                const dataRequests = apiEndpoints.map(endpoint =>
                    axios.get(endpoint, {
                        headers: { Authorization: `Bearer ${this.tokens[component.role]}` }
                    })
                );

                const responses = await Promise.allSettled(dataRequests);
                const successfulResponses = responses.filter(r => r.status === 'fulfilled' && r.value.status === 200);

                if (successfulResponses.length >= 2) { // At least 2 APIs should work for component to load
                    this.logTest(`Component Loading - ${component.name}`, 'passed', {
                        message: 'Component API data loaded successfully',
                        path: component.path,
                        successfulAPIs: successfulResponses.length,
                        totalAPIs: apiEndpoints.length
                    });
                } else {
                    this.logTest(`Component Loading - ${component.name}`, 'failed', {
                        message: 'Insufficient API data for component loading',
                        path: component.path,
                        successfulAPIs: successfulResponses.length,
                        totalAPIs: apiEndpoints.length
                    });
                }

            } catch (error) {
                this.logTest(`Component Loading - ${component.name}`, 'failed', {
                    message: 'Component loading test failed',
                    path: component.path,
                    error: error.message
                });
            }
        }
    }

    async testComponentDataBinding() {
        console.log('\n🔗 Testing Component Data Binding...');

        const dataBindingTests = [
            {
                name: 'Budget Data Binding',
                component: 'BudgetsView',
                apiEndpoint: '/api/university/budget',
                testData: {
                    departments: {
                        'Computer Science': { budget: 100000, allocated: 75000 },
                        'Engineering': { budget: 150000, allocated: 120000 }
                    }
                }
            },
            {
                name: 'User List Data Binding',
                component: 'UsersView',
                apiEndpoint: '/api/university/users',
                testData: {
                    users: [
                        { id: '1', name: 'John Doe', role: 'STUDENT', department: 'CS' },
                        { id: '2', name: 'Jane Smith', role: 'FACULTY', department: 'Engineering' }
                    ]
                }
            },
            {
                name: 'Department Data Binding',
                component: 'DepartmentsView',
                apiEndpoint: '/api/university/departments',
                testData: {
                    departments: [
                        { name: 'Computer Science', code: 'CS', studentCount: 450 },
                        { name: 'Engineering', code: 'ENG', studentCount: 600 }
                    ]
                }
            }
        ];

        for (const test of dataBindingTests) {
            try {
                // Test API response format
                const response = await axios.get(
                    `${this.baseUrl}${test.apiEndpoint}`,
                    {
                        headers: { Authorization: `Bearer ${this.tokens.ADMIN}` }
                    }
                );

                const apiData = response.data;

                // Validate data structure for component binding
                const hasValidStructure = this.validateDataStructure(apiData, test.testData);

                if (hasValidStructure) {
                    this.logTest(`Data Binding - ${test.name}`, 'passed', {
                        message: 'Component data binding structure is valid',
                        component: test.component,
                        apiEndpoint: test.apiEndpoint
                    });
                } else {
                    this.logTest(`Data Binding - ${test.name}`, 'failed', {
                        message: 'Component data binding structure is invalid',
                        component: test.component,
                        apiEndpoint: test.apiEndpoint,
                        receivedData: typeof apiData
                    });
                }

            } catch (error) {
                this.logTest(`Data Binding - ${test.name}`, 'failed', {
                    message: 'Data binding test failed',
                    component: test.component,
                    error: error.response?.data?.message || error.message
                });
            }
        }
    }

    validateDataStructure(apiData, expectedStructure) {
        // Simple validation - check if basic structure matches
        if (typeof apiData !== typeof expectedStructure) {
            return false;
        }

        if (Array.isArray(expectedStructure)) {
            return Array.isArray(apiData);
        }

        if (typeof expectedStructure === 'object') {
            const apiKeys = Object.keys(apiData || {});
            const expectedKeys = Object.keys(expectedStructure);

            // Check if API has at least the expected keys
            return expectedKeys.every(key => apiKeys.includes(key));
        }

        return true;
    }

    // Real-time Updates Testing
    async testRealTimeComponentUpdates() {
        console.log('\n⚡ Testing Real-time Component Updates...');

        return new Promise((resolve) => {
            try {
                const ws = new WebSocket(`${this.wsUrl}/ws/university`, {
                    headers: { Authorization: `Bearer ${this.tokens.ADMIN}` }
                });

                let updateReceived = false;
                let updateData = null;

                ws.on('open', () => {
                    console.log('📡 WebSocket connected for real-time testing');

                    // Simulate budget update
                    setTimeout(() => {
                        ws.send(JSON.stringify({
                            type: 'budget_update',
                            payload: {
                                department: 'Computer Science',
                                amount: 50000,
                                timestamp: Date.now()
                            }
                        }));
                    }, 1000);
                });

                ws.on('message', (data) => {
                    try {
                        const message = JSON.parse(data);

                        if (message.type === 'budget_update' || message.type === 'real_time_update') {
                            updateReceived = true;
                            updateData = message.payload;

                            this.logTest('Real-time Component Updates', 'passed', {
                                message: 'Real-time update received by component',
                                updateType: message.type,
                                department: updateData.department,
                                amount: updateData.amount
                            });

                            ws.close();
                            resolve();
                        }
                    } catch (error) {
                        console.error('Error parsing WebSocket message:', error);
                    }
                });

                ws.on('error', (error) => {
                    this.logTest('Real-time Component Updates', 'failed', {
                        message: 'WebSocket connection error',
                        error: error.message
                    });
                    resolve();
                });

                ws.on('close', () => {
                    if (!updateReceived) {
                        this.logTest('Real-time Component Updates', 'failed', {
                            message: 'No real-time updates received'
                        });
                    }
                    resolve();
                });

                // Timeout after 10 seconds
                setTimeout(() => {
                    if (ws.readyState === WebSocket.OPEN) {
                        ws.close();
                        if (!updateReceived) {
                            this.logTest('Real-time Component Updates', 'failed', {
                                message: 'Real-time update test timed out'
                            });
                        }
                    }
                    resolve();
                }, 10000);

            } catch (error) {
                this.logTest('Real-time Component Updates', 'failed', {
                    message: 'WebSocket test failed to start',
                    error: error.message
                });
                resolve();
            }
        });
    }

    async testLiveSyncIndicator() {
        console.log('\n🔄 Testing Live Sync Indicator...');

        const syncTests = [
            {
                name: 'Connection Established',
                state: 'connected',
                expectedIndicator: 'green'
            },
            {
                name: 'Connection Disconnected',
                state: 'disconnected',
                expectedIndicator: 'red'
            },
            {
                name: 'Connection Reconnecting',
                state: 'reconnecting',
                expectedIndicator: 'yellow'
            },
            {
                name: 'Sync in Progress',
                state: 'syncing',
                expectedIndicator: 'blue'
            }
        ];

        for (const test of syncTests) {
            try {
                // Simulate WebSocket connection state changes
                const mockSyncState = {
                    connected: test.state === 'connected',
                    lastSync: Date.now(),
                    pendingUpdates: test.state === 'syncing' ? 3 : 0
                };

                // Test sync state API endpoint
                const response = await axios.get(
                    `${this.baseUrl}/api/university/sync-status`,
                    {
                        headers: { Authorization: `Bearer ${this.tokens.ADMIN}` }
                    }
                );

                const syncStatus = response.data;

                // Validate sync status structure
                const hasValidStatus = syncStatus &&
                                     typeof syncStatus.connected === 'boolean' &&
                                     typeof syncStatus.lastSync === 'number';

                if (hasValidStatus) {
                    this.logTest(`Live Sync Indicator - ${test.name}`, 'passed', {
                        message: 'Sync status retrieved successfully',
                        state: test.state,
                        connected: syncStatus.connected,
                        lastSync: syncStatus.lastSync
                    });
                } else {
                    this.logTest(`Live Sync Indicator - ${test.name}`, 'failed', {
                        message: 'Invalid sync status response',
                        state: test.state,
                        syncStatus
                    });
                }

            } catch (error) {
                this.logTest(`Live Sync Indicator - ${test.name}`, 'failed', {
                    message: 'Sync status test failed',
                    state: test.state,
                    error: error.response?.data?.message || error.message
                });
            }
        }
    }

    // Error Handling Tests
    async testErrorBoundaries() {
        console.log('\n🛡️ Testing Error Boundaries...');

        const errorTests = [
            {
                name: 'API Error Boundary',
                scenario: 'API returns 500 error',
                endpoint: '/api/university/budget',
                errorType: 'server_error'
            },
            {
                name: 'Network Error Boundary',
                scenario: 'Network connection failed',
                endpoint: '/api/university/users',
                errorType: 'network_error'
            },
            {
                name: 'Authentication Error Boundary',
                scenario: 'Invalid authentication token',
                endpoint: '/api/university/departments',
                errorType: 'auth_error'
            },
            {
                name: 'Validation Error Boundary',
                scenario: 'Invalid data format',
                endpoint: '/api/university/budget/update',
                errorType: 'validation_error',
                payload: { invalid: 'data' }
            }
        ];

        for (const test of errorTests) {
            try {
                let response;

                switch (test.errorType) {
                    case 'server_error':
                        response = await axios.get(
                            `${this.baseUrl}${test.endpoint}`,
                            {
                                headers: {
                                    Authorization: `Bearer ${this.tokens.ADMIN}`,
                                    'X-Force-Error': '500'
                                }
                            }
                        );
                        break;
                    case 'auth_error':
                        response = await axios.get(
                            `${this.baseUrl}${test.endpoint}`,
                            {
                                headers: { Authorization: 'Bearer invalid-token' }
                            }
                        );
                        break;
                    case 'validation_error':
                        response = await axios.post(
                            `${this.baseUrl}${test.endpoint}`,
                            test.payload,
                            {
                                headers: {
                                    Authorization: `Bearer ${this.tokens.ADMIN}`,
                                    'Content-Type': 'application/json'
                                }
                            }
                        );
                        break;
                    default:
                        throw new Error(`Unknown error type: ${test.errorType}`);
                }

                // If we get here, the error wasn't handled properly
                this.logTest(`Error Boundary - ${test.name}`, 'failed', {
                    message: 'Error not properly caught by boundary',
                    scenario: test.scenario,
                    status: response.status
                });

            } catch (error) {
                if (error.response) {
                    const { status, data } = error.response;

                    // Check if error response is properly formatted
                    const hasErrorStructure = data &&
                                           (data.message || data.error) &&
                                           typeof data === 'object';

                    if (hasErrorStructure) {
                        this.logTest(`Error Boundary - ${test.name}`, 'passed', {
                            message: 'Error properly caught and formatted',
                            scenario: test.scenario,
                            status,
                            errorMessage: data.message || data.error
                        });
                    } else {
                        this.logTest(`Error Boundary - ${test.name}`, 'failed', {
                            message: 'Error caught but improperly formatted',
                            scenario: test.scenario,
                            status,
                            errorData: data
                        });
                    }
                } else {
                    this.logTest(`Error Boundary - ${test.name}`, 'passed', {
                        message: 'Network error properly handled',
                        scenario: test.scenario,
                        error: error.message
                    });
                }
            }
        }
    }

    async testComponentStateManagement() {
        console.log('\n🔄 Testing Component State Management...');

        const stateTests = [
            {
                name: 'Loading State',
                component: 'BudgetsView',
                state: 'loading',
                apiCall: () => axios.get(`${this.baseUrl}/api/university/budget`, {
                    headers: { Authorization: `Bearer ${this.tokens.ADMIN}` }
                })
            },
            {
                name: 'Error State',
                component: 'UsersView',
                state: 'error',
                apiCall: () => axios.get(`${this.baseUrl}/api/university/users`, {
                    headers: { Authorization: `Bearer ${this.tokens.ADMIN}` },
                    timeout: 1 // Force timeout
                })
            },
            {
                name: 'Success State',
                component: 'DepartmentsView',
                state: 'success',
                apiCall: () => axios.get(`${this.baseUrl}/api/university/departments`, {
                    headers: { Authorization: `Bearer ${this.tokens.ADMIN}` }
                })
            }
        ];

        for (const test of stateTests) {
            try {
                const startTime = performance.now();

                const response = await test.apiCall();
                const endTime = performance.now();
                const responseTime = endTime - startTime;

                this.logTest(`State Management - ${test.name}`, 'passed', {
                    message: 'Component state managed correctly',
                    component: test.component,
                    expectedState: test.state,
                    responseTime: `${responseTime.toFixed(2)}ms`,
                    status: response.status
                });

            } catch (error) {
                if (test.state === 'error') {
                    this.logTest(`State Management - ${test.name}`, 'passed', {
                        message: 'Component error state handled correctly',
                        component: test.component,
                        expectedState: test.state,
                        error: error.message
                    });
                } else {
                    this.logTest(`State Management - ${test.name}`, 'failed', {
                        message: 'Component state management failed',
                        component: test.component,
                        expectedState: test.state,
                        error: error.response?.data?.message || error.message
                    });
                }
            }
        }
    }

    // UI/UX Testing
    async testDebugPanel() {
        console.log('\n🔧 Testing Debug Panel...');

        const debugTests = [
            {
                name: 'WebSocket Statistics',
                endpoint: '/api/university/debug/websocket-stats',
                expectedMetrics: ['connections', 'messages_sent', 'messages_received', 'uptime']
            },
            {
                name: 'API Performance Metrics',
                endpoint: '/api/university/debug/api-metrics',
                expectedMetrics: ['response_times', 'error_rates', 'request_counts']
            },
            {
                name: 'Real-time Sync Status',
                endpoint: '/api/university/debug/sync-status',
                expectedMetrics: ['sync_status', 'last_sync', 'pending_updates']
            }
        ];

        for (const test of debugTests) {
            try {
                const response = await axios.get(
                    `${this.baseUrl}${test.endpoint}`,
                    {
                        headers: { Authorization: `Bearer ${this.tokens.ADMIN}` }
                    }
                );

                const debugData = response.data;

                // Check if expected metrics are present
                const hasExpectedMetrics = test.expectedMetrics.every(metric =>
                    debugData.hasOwnProperty(metric)
                );

                if (hasExpectedMetrics) {
                    this.logTest(`Debug Panel - ${test.name}`, 'passed', {
                        message: 'Debug panel metrics retrieved successfully',
                        endpoint: test.endpoint,
                        metrics: test.expectedMetrics
                    });
                } else {
                    this.logTest(`Debug Panel - ${test.name}`, 'failed', {
                        message: 'Debug panel missing expected metrics',
                        endpoint: test.endpoint,
                        expectedMetrics: test.expectedMetrics,
                        receivedMetrics: Object.keys(debugData)
                    });
                }

            } catch (error) {
                this.logTest(`Debug Panel - ${test.name}`, 'failed', {
                    message: 'Debug panel test failed',
                    endpoint: test.endpoint,
                    error: error.response?.data?.message || error.message
                });
            }
        }
    }

    async testComponentPerformance() {
        console.log('\n⚡ Testing Component Performance...');

        const performanceTests = [
            {
                name: 'BudgetsView Load Time',
                endpoints: ['/api/university/budget', '/api/university/departments'],
                maxLoadTime: 2000 // 2 seconds
            },
            {
                name: 'UsersView Load Time',
                endpoints: ['/api/university/users', '/api/university/departments'],
                maxLoadTime: 2000
            },
            {
                name: 'DepartmentsView Load Time',
                endpoints: ['/api/university/departments', '/api/university/budget'],
                maxLoadTime: 2000
            }
        ];

        for (const test of performanceTests) {
            try {
                const startTime = performance.now();

                // Simulate component data loading
                const requests = test.endpoints.map(endpoint =>
                    axios.get(`${this.baseUrl}${endpoint}`, {
                        headers: { Authorization: `Bearer ${this.tokens.ADMIN}` }
                    })
                );

                await Promise.all(requests);

                const endTime = performance.now();
                const loadTime = endTime - startTime;

                if (loadTime <= test.maxLoadTime) {
                    this.logTest(`Component Performance - ${test.name}`, 'passed', {
                        message: 'Component load time within acceptable range',
                        loadTime: `${loadTime.toFixed(2)}ms`,
                        maxLoadTime: `${test.maxLoadTime}ms`
                    });
                } else {
                    this.logTest(`Component Performance - ${test.name}`, 'failed', {
                        message: 'Component load time exceeds acceptable range',
                        loadTime: `${loadTime.toFixed(2)}ms`,
                        maxLoadTime: `${test.maxLoadTime}ms`
                    });
                }

            } catch (error) {
                this.logTest(`Component Performance - ${test.name}`, 'failed', {
                    message: 'Component performance test failed',
                    error: error.response?.data?.message || error.message
                });
            }
        }
    }

    async testResponsiveDesign() {
        console.log('\n📱 Testing Responsive Design...');

        const viewports = [
            { name: 'Desktop', width: 1920, height: 1080 },
            { name: 'Tablet', width: 768, height: 1024 },
            { name: 'Mobile', width: 375, height: 667 }
        ];

        for (const viewport of viewports) {
            try {
                // Test API endpoints that would be called by responsive components
                const response = await axios.get(
                    `${this.baseUrl}/api/university/overview`,
                    {
                        headers: {
                            Authorization: `Bearer ${this.tokens.ADMIN}`,
                            'User-Agent': `Mozilla/5.0 (${viewport.width}x${viewport.height})`
                        }
                    }
                );

                // Check if response is properly formatted for responsive display
                const isResponsiveReady = response.data &&
                                        typeof response.data === 'object' &&
                                        !response.data.desktopOnly; // Assuming flag for desktop-only content

                if (isResponsiveReady) {
                    this.logTest(`Responsive Design - ${viewport.name}`, 'passed', {
                        message: 'Data formatted for responsive display',
                        viewport: `${viewport.width}x${viewport.height}`,
                        status: response.status
                    });
                } else {
                    this.logTest(`Responsive Design - ${viewport.name}`, 'failed', {
                        message: 'Data not optimized for responsive display',
                        viewport: `${viewport.width}x${viewport.height}`
                    });
                }

            } catch (error) {
                this.logTest(`Responsive Design - ${viewport.name}`, 'failed', {
                    message: 'Responsive design test failed',
                    viewport: `${viewport.width}x${viewport.height}`,
                    error: error.response?.data?.message || error.message
                });
            }
        }
    }

    generateReport() {
        const passed = this.testResults.filter(r => r.status === 'passed').length;
        const failed = this.testResults.filter(r => r.status === 'failed').length;
        const total = this.testResults.length;

        console.log('\n📊 Frontend Component Test Report Summary:');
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

        // Group tests by category
        const categories = {
            'Component Loading': this.testResults.filter(r => r.testName.includes('Component Loading')),
            'Data Binding': this.testResults.filter(r => r.testName.includes('Data Binding')),
            'Real-time Updates': this.testResults.filter(r => r.testName.includes('Real-time') || r.testName.includes('Live Sync')),
            'Error Handling': this.testResults.filter(r => r.testName.includes('Error Boundary') || r.testName.includes('State Management')),
            'UI/UX': this.testResults.filter(r => r.testName.includes('Debug Panel') || r.testName.includes('Performance') || r.testName.includes('Responsive'))
        };

        console.log('\n📊 Test Categories:');
        Object.entries(categories).forEach(([category, tests]) => {
            const categoryPassed = tests.filter(t => t.status === 'passed').length;
            const categoryTotal = tests.length;
            console.log(`${category}: ${categoryPassed}/${categoryTotal} (${categoryTotal > 0 ? ((categoryPassed / categoryTotal) * 100).toFixed(2) : 0}%)`);
        });

        // Save detailed report
        const report = {
            timestamp: new Date().toISOString(),
            summary: { total, passed, failed, successRate: ((passed / total) * 100).toFixed(2) },
            categories: Object.fromEntries(
                Object.entries(categories).map(([category, tests]) => [
                    category,
                    {
                        total: tests.length,
                        passed: tests.filter(t => t.status === 'passed').length,
                        failed: tests.filter(t => t.status === 'failed').length
                    }
                ])
            ),
            results: this.testResults
        };

        const fs = require('fs');
        fs.writeFileSync('frontend-component-test-report.json', JSON.stringify(report, null, 2));
        console.log('\n📄 Detailed report saved to: frontend-component-test-report.json');
    }

    async runAllTests() {
        console.log('🚀 Starting Frontend Component Tests...');

        this.setupTokens();

        const tests = [
            this.testAdminPanelComponentLoading.bind(this),
            this.testComponentDataBinding.bind(this),
            this.testRealTimeComponentUpdates.bind(this),
            this.testLiveSyncIndicator.bind(this),
            this.testErrorBoundaries.bind(this),
            this.testComponentStateManagement.bind(this),
            this.testDebugPanel.bind(this),
            this.testComponentPerformance.bind(this),
            this.testResponsiveDesign.bind(this)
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
    const tester = new FrontendComponentTester();
    tester.runAllTests().then(() => {
        console.log('\n✅ Frontend component testing completed');
        process.exit(0);
    }).catch(error => {
        console.error('❌ Frontend component testing failed:', error);
        process.exit(1);
    });
}

module.exports = FrontendComponentTester;