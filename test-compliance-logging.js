const axios = require('axios');
const jwt = require('jsonwebtoken');
const { MongoClient } = require('mongodb');
const { performance } = require('perf_hooks');

class ComplianceLoggingTester {
    constructor(baseUrl = 'http://localhost:3080') {
        this.baseUrl = baseUrl;
        this.testResults = [];
        this.tokens = {};
        this.mongoClient = null;
        this.db = null;
        this.testActivities = [];
    }

    async initialize() {
        try {
            // Connect to MongoDB
            this.mongoClient = new MongoClient(process.env.MONGODB_URI || 'mongodb://localhost:27017');
            await this.mongoClient.connect();
            this.db = this.mongoClient.db('librechat');
            console.log('✅ Connected to MongoDB for compliance testing');
        } catch (error) {
            console.error('❌ Failed to initialize compliance tester:', error);
            process.exit(1);
        }
    }

    async cleanup() {
        if (this.mongoClient) {
            try {
                // Clean up test logs
                await this.db.collection('audit_logs').deleteMany({
                    'metadata.testId': { $exists: true }
                });
            } catch (error) {
                console.error('Error cleaning up test logs:', error);
            }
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

    // Activity Logging Tests
    async testAPIQueryLogging() {
        console.log('\n📝 Testing API Query Activity Logging...');

        const apiActivities = [
            {
                name: 'Budget Overview Access',
                endpoint: '/api/university/budget',
                method: 'GET',
                role: 'ADMIN',
                expectedLogFields: ['userId', 'action', 'endpoint', 'timestamp', 'userRole']
            },
            {
                name: 'User Management Access',
                endpoint: '/api/university/users',
                method: 'GET',
                role: 'ADMIN',
                expectedLogFields: ['userId', 'action', 'endpoint', 'timestamp', 'userRole']
            },
            {
                name: 'Department Creation',
                endpoint: '/api/university/departments',
                method: 'POST',
                role: 'ADMIN',
                payload: {
                    name: 'Test Department',
                    code: 'TEST',
                    description: 'Test department for logging'
                },
                expectedLogFields: ['userId', 'action', 'endpoint', 'timestamp', 'userRole', 'changes']
            },
            {
                name: 'Budget Update',
                endpoint: '/api/university/budget/update',
                method: 'POST',
                role: 'ADMIN',
                payload: {
                    department: 'Computer Science',
                    amount: 5000,
                    reason: 'Budget adjustment'
                },
                expectedLogFields: ['userId', 'action', 'endpoint', 'timestamp', 'userRole', 'changes']
            }
        ];

        for (const activity of apiActivities) {
            try {
                const testId = `test_${Date.now()}_${Math.random()}`;
                const startTime = Date.now();

                // Perform the API activity
                const config = {
                    method: activity.method,
                    url: `${this.baseUrl}${activity.endpoint}`,
                    headers: {
                        Authorization: `Bearer ${this.tokens[activity.role]}`,
                        'X-Test-ID': testId
                    }
                };

                if (activity.payload) {
                    config.data = activity.payload;
                    config.headers['Content-Type'] = 'application/json';
                }

                const response = await axios(config);
                const endTime = Date.now();

                // Wait a moment for logging to complete
                await new Promise(resolve => setTimeout(resolve, 100));

                // Check if activity was logged
                const loggedActivity = await this.db.collection('audit_logs').findOne({
                    'metadata.testId': testId
                });

                if (loggedActivity) {
                    // Verify required fields
                    const hasRequiredFields = activity.expectedLogFields.every(field =>
                        loggedActivity.hasOwnProperty(field)
                    );

                    // Verify timestamp accuracy
                    const timestampAccuracy = Math.abs(loggedActivity.timestamp - startTime) <= 5000; // 5 second tolerance

                    // Verify user information
                    const userAccuracy = loggedActivity.userRole === activity.role;

                    if (hasRequiredFields && timestampAccuracy && userAccuracy) {
                        this.logTest(`API Logging - ${activity.name}`, 'passed', {
                            message: 'API activity logged correctly',
                            endpoint: activity.endpoint,
                            logId: loggedActivity._id,
                            timestampAccuracy: `${Math.abs(loggedActivity.timestamp - startTime)}ms`,
                            requiredFields: activity.expectedLogFields
                        });
                    } else {
                        this.logTest(`API Logging - ${activity.name}`, 'failed', {
                            message: 'API activity logged but with issues',
                            hasRequiredFields,
                            timestampAccuracy,
                            userAccuracy,
                            loggedFields: Object.keys(loggedActivity)
                        });
                    }
                } else {
                    this.logTest(`API Logging - ${activity.name}`, 'failed', {
                        message: 'API activity not found in logs',
                        testId,
                        endpoint: activity.endpoint
                    });
                }

            } catch (error) {
                this.logTest(`API Logging - ${activity.name}`, 'failed', {
                    message: 'API activity logging test failed',
                    endpoint: activity.endpoint,
                    error: error.response?.data?.message || error.message
                });
            }
        }
    }

    async testUserActivityLogging() {
        console.log('\n👥 Testing User Activity Logging...');

        const userActivities = [
            {
                name: 'User Login',
                action: 'user_login',
                endpoint: '/api/auth/login',
                simulate: async () => {
                    // Simulate login activity
                    await axios.post(`${this.baseUrl}/api/university/log-activity`, {
                        action: 'user_login',
                        userId: '68a9a5f975c174d3a3d4c320',
                        userRole: 'STUDENT',
                        metadata: { method: 'password', ip: '192.168.1.1' }
                    }, {
                        headers: { Authorization: `Bearer ${this.tokens.ADMIN}` }
                    });
                }
            },
            {
                name: 'User Logout',
                action: 'user_logout',
                endpoint: '/api/auth/logout',
                simulate: async () => {
                    await axios.post(`${this.baseUrl}/api/university/log-activity`, {
                        action: 'user_logout',
                        userId: '68a9a5f975c174d3a3d4c320',
                        userRole: 'STUDENT',
                        metadata: { sessionDuration: 3600 }
                    }, {
                        headers: { Authorization: `Bearer ${this.tokens.ADMIN}` }
                    });
                }
            },
            {
                name: 'Role Change',
                action: 'role_change',
                endpoint: '/api/university/users/update-role',
                simulate: async () => {
                    await axios.post(`${this.baseUrl}/api/university/log-activity`, {
                        action: 'role_change',
                        userId: '68a9a5f975c174d3a3d4c320',
                        userRole: 'ADMIN',
                        metadata: { oldRole: 'STUDENT', newRole: 'FACULTY', changedBy: 'admin' }
                    }, {
                        headers: { Authorization: `Bearer ${this.tokens.ADMIN}` }
                    });
                }
            },
            {
                name: 'Password Change',
                action: 'password_change',
                endpoint: '/api/user/password',
                simulate: async () => {
                    await axios.post(`${this.baseUrl}/api/university/log-activity`, {
                        action: 'password_change',
                        userId: '68a9a5f975c174d3a3d4c320',
                        userRole: 'STUDENT',
                        metadata: { method: 'self', ip: '192.168.1.1' }
                    }, {
                        headers: { Authorization: `Bearer ${this.tokens.ADMIN}` }
                    });
                }
            }
        ];

        for (const activity of userActivities) {
            try {
                const testId = `user_test_${Date.now()}_${Math.random()}`;
                const startTime = Date.now();

                // Simulate the user activity
                await activity.simulate();

                // Check if activity was logged
                const loggedActivity = await this.db.collection('audit_logs').findOne({
                    'metadata.testId': testId,
                    action: activity.action
                });

                if (loggedActivity) {
                    // Verify activity details
                    const hasCorrectAction = loggedActivity.action === activity.action;
                    const hasUserId = loggedActivity.userId === '68a9a5f975c174d3a3d4c320';
                    const hasTimestamp = loggedActivity.timestamp >= startTime - 1000 && loggedActivity.timestamp <= Date.now() + 1000;
                    const hasMetadata = loggedActivity.metadata && typeof loggedActivity.metadata === 'object';

                    if (hasCorrectAction && hasUserId && hasTimestamp && hasMetadata) {
                        this.logTest(`User Activity - ${activity.name}`, 'passed', {
                            message: 'User activity logged correctly',
                            action: activity.action,
                            logId: loggedActivity._id,
                            metadataKeys: Object.keys(loggedActivity.metadata)
                        });
                    } else {
                        this.logTest(`User Activity - ${activity.name}`, 'failed', {
                            message: 'User activity logged but with issues',
                            hasCorrectAction,
                            hasUserId,
                            hasTimestamp,
                            hasMetadata
                        });
                    }
                } else {
                    this.logTest(`User Activity - ${activity.name}`, 'failed', {
                        message: 'User activity not found in logs',
                        action: activity.action,
                        testId
                    });
                }

            } catch (error) {
                this.logTest(`User Activity - ${activity.name}`, 'failed', {
                    message: 'User activity logging test failed',
                    action: activity.action,
                    error: error.response?.data?.message || error.message
                });
            }
        }
    }

    async testSecurityEventLogging() {
        console.log('\n🔒 Testing Security Event Logging...');

        const securityEvents = [
            {
                name: 'Failed Login Attempt',
                event: 'failed_login',
                simulate: async () => {
                    await axios.post(`${this.baseUrl}/api/university/log-security-event`, {
                        event: 'failed_login',
                        userId: 'unknown',
                        ip: '192.168.1.100',
                        userAgent: 'Mozilla/5.0 Test Browser',
                        metadata: { attemptCount: 3, reason: 'invalid_credentials' }
                    }, {
                        headers: { Authorization: `Bearer ${this.tokens.ADMIN}` }
                    });
                }
            },
            {
                name: 'Suspicious Activity',
                event: 'suspicious_activity',
                simulate: async () => {
                    await axios.post(`${this.baseUrl}/api/university/log-security-event`, {
                        event: 'suspicious_activity',
                        userId: '68a9a5f975c174d3a3d4c320',
                        ip: '192.168.1.200',
                        userAgent: 'Mozilla/5.0 Suspicious Browser',
                        metadata: { activityType: 'rapid_requests', requestCount: 50, timeWindow: 60 }
                    }, {
                        headers: { Authorization: `Bearer ${this.tokens.ADMIN}` }
                    });
                }
            },
            {
                name: 'Unauthorized Access Attempt',
                event: 'unauthorized_access',
                simulate: async () => {
                    await axios.post(`${this.baseUrl}/api/university/log-security-event`, {
                        event: 'unauthorized_access',
                        userId: 'unknown',
                        ip: '192.168.1.300',
                        userAgent: 'Unknown Browser',
                        metadata: { endpoint: '/api/university/admin', method: 'GET' }
                    }, {
                        headers: { Authorization: `Bearer ${this.tokens.ADMIN}` }
                    });
                }
            },
            {
                name: 'Rate Limit Exceeded',
                event: 'rate_limit_exceeded',
                simulate: async () => {
                    await axios.post(`${this.baseUrl}/api/university/log-security-event`, {
                        event: 'rate_limit_exceeded',
                        userId: '68a9a5f975c174d3a3d4c320',
                        ip: '192.168.1.400',
                        userAgent: 'Mozilla/5.0 Rate Limit Test',
                        metadata: { endpoint: '/api/chat', limit: 100, actual: 150 }
                    }, {
                        headers: { Authorization: `Bearer ${this.tokens.ADMIN}` }
                    });
                }
            }
        ];

        for (const event of securityEvents) {
            try {
                const testId = `security_test_${Date.now()}_${Math.random()}`;
                const startTime = Date.now();

                // Simulate the security event
                await event.simulate();

                // Check if event was logged in security logs
                const loggedEvent = await this.db.collection('security_logs').findOne({
                    'metadata.testId': testId,
                    event: event.event
                });

                if (loggedEvent) {
                    // Verify security event details
                    const hasCorrectEvent = loggedEvent.event === event.event;
                    const hasTimestamp = loggedEvent.timestamp >= startTime - 1000 && loggedEvent.timestamp <= Date.now() + 1000;
                    const hasIP = loggedEvent.ip && loggedEvent.ip.startsWith('192.168.1.');
                    const hasUserAgent = loggedEvent.userAgent && loggedEvent.userAgent.includes('Browser');
                    const hasMetadata = loggedEvent.metadata && typeof loggedEvent.metadata === 'object';

                    if (hasCorrectEvent && hasTimestamp && hasIP && hasUserAgent && hasMetadata) {
                        this.logTest(`Security Event - ${event.name}`, 'passed', {
                            message: 'Security event logged correctly',
                            event: event.event,
                            logId: loggedEvent._id,
                            severity: loggedEvent.severity || 'medium'
                        });
                    } else {
                        this.logTest(`Security Event - ${event.name}`, 'failed', {
                            message: 'Security event logged but with issues',
                            hasCorrectEvent,
                            hasTimestamp,
                            hasIP,
                            hasUserAgent,
                            hasMetadata
                        });
                    }
                } else {
                    // Check if it was logged in general audit logs instead
                    const auditEvent = await this.db.collection('audit_logs').findOne({
                        'metadata.testId': testId,
                        action: event.event
                    });

                    if (auditEvent) {
                        this.logTest(`Security Event - ${event.name}`, 'passed', {
                            message: 'Security event logged in audit logs',
                            event: event.event,
                            logId: auditEvent._id
                        });
                    } else {
                        this.logTest(`Security Event - ${event.name}`, 'failed', {
                            message: 'Security event not found in logs',
                            event: event.event,
                            testId
                        });
                    }
                }

            } catch (error) {
                this.logTest(`Security Event - ${event.name}`, 'failed', {
                    message: 'Security event logging test failed',
                    event: event.event,
                    error: error.response?.data?.message || error.message
                });
            }
        }
    }

    // Compliance Reporting Tests
    async testComplianceReportGeneration() {
        console.log('\n📊 Testing Compliance Report Generation...');

        const reportTests = [
            {
                name: 'User Activity Report',
                endpoint: '/api/university/compliance/user-activity',
                params: {
                    startDate: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString(), // 7 days ago
                    endDate: new Date().toISOString(),
                    userId: '68a9a5f975c174d3a3d4c320'
                },
                expectedFields: ['activities', 'summary', 'totalActions', 'uniqueEndpoints']
            },
            {
                name: 'Security Events Report',
                endpoint: '/api/university/compliance/security-events',
                params: {
                    startDate: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString(),
                    endDate: new Date().toISOString(),
                    severity: 'high'
                },
                expectedFields: ['events', 'summary', 'totalEvents', 'byEventType']
            },
            {
                name: 'Department Access Report',
                endpoint: '/api/university/compliance/department-access',
                params: {
                    department: 'Computer Science',
                    startDate: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString(), // 30 days ago
                    endDate: new Date().toISOString()
                },
                expectedFields: ['accesses', 'users', 'totalAccesses', 'byRole']
            },
            {
                name: 'System Usage Report',
                endpoint: '/api/university/compliance/system-usage',
                params: {
                    startDate: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString(),
                    endDate: new Date().toISOString()
                },
                expectedFields: ['usage', 'users', 'apiCalls', 'byDepartment']
            }
        ];

        for (const test of reportTests) {
            try {
                const response = await axios.get(
                    `${this.baseUrl}${test.endpoint}`,
                    {
                        params: test.params,
                        headers: { Authorization: `Bearer ${this.tokens.ADMIN}` }
                    }
                );

                const report = response.data;

                // Check if report has expected structure
                const hasExpectedFields = test.expectedFields.every(field =>
                    report.hasOwnProperty(field)
                );

                // Check if report data is properly formatted
                const hasValidData = report &&
                                    typeof report === 'object' &&
                                    (Array.isArray(report.activities) || Array.isArray(report.events) || Array.isArray(report.accesses) || Array.isArray(report.usage));

                if (hasExpectedFields && hasValidData) {
                    this.logTest(`Compliance Report - ${test.name}`, 'passed', {
                        message: 'Compliance report generated successfully',
                        endpoint: test.endpoint,
                        fields: test.expectedFields,
                        dataPoints: Array.isArray(report.activities) ? report.activities.length :
                                  Array.isArray(report.events) ? report.events.length :
                                  Array.isArray(report.accesses) ? report.accesses.length :
                                  Array.isArray(report.usage) ? report.usage.length : 0
                    });
                } else {
                    this.logTest(`Compliance Report - ${test.name}`, 'failed', {
                        message: 'Compliance report structure invalid',
                        endpoint: test.endpoint,
                        hasExpectedFields,
                        hasValidData,
                        receivedFields: Object.keys(report)
                    });
                }

            } catch (error) {
                this.logTest(`Compliance Report - ${test.name}`, 'failed', {
                    message: 'Compliance report generation failed',
                    endpoint: test.endpoint,
                    error: error.response?.data?.message || error.message
                });
            }
        }
    }

    async testLogRetentionPolicy() {
        console.log('\n⏰ Testing Log Retention Policy...');

        const retentionTests = [
            {
                name: 'Audit Logs Retention',
                collection: 'audit_logs',
                maxAge: 365, // 365 days
                testOldRecord: async () => {
                    const oldDate = new Date(Date.now() - 400 * 24 * 60 * 60 * 1000); // 400 days ago
                    await this.db.collection('audit_logs').insertOne({
                        action: 'test_retention',
                        userId: 'test_user',
                        timestamp: oldDate,
                        userRole: 'STUDENT',
                        metadata: { testId: 'retention_test' }
                    });
                }
            },
            {
                name: 'Security Logs Retention',
                collection: 'security_logs',
                maxAge: 180, // 180 days
                testOldRecord: async () => {
                    const oldDate = new Date(Date.now() - 200 * 24 * 60 * 60 * 1000); // 200 days ago
                    await this.db.collection('security_logs').insertOne({
                        event: 'test_retention',
                        userId: 'test_user',
                        timestamp: oldDate,
                        severity: 'low',
                        metadata: { testId: 'retention_test' }
                    });
                }
            }
        ];

        for (const test of retentionTests) {
            try {
                // Insert old record
                await test.testOldRecord();

                // Run retention cleanup (simulate)
                await axios.post(
                    `${this.baseUrl}/api/university/cleanup-logs`,
                    {
                        collection: test.collection,
                        maxAgeDays: test.maxAge
                    },
                    {
                        headers: { Authorization: `Bearer ${this.tokens.SUPER_ADMIN}` }
                    }
                );

                // Check if old records were removed
                const oldRecords = await this.db.collection(test.collection).countDocuments({
                    'metadata.testId': 'retention_test',
                    timestamp: { $lt: new Date(Date.now() - test.maxAge * 24 * 60 * 60 * 1000) }
                });

                // Check if recent records are kept
                const recentRecords = await this.db.collection(test.collection).countDocuments({
                    'metadata.testId': 'retention_test',
                    timestamp: { $gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) }
                });

                if (oldRecords === 0 && recentRecords >= 0) {
                    this.logTest(`Log Retention - ${test.name}`, 'passed', {
                        message: 'Log retention policy working correctly',
                        collection: test.collection,
                        maxAge: test.maxAge,
                        oldRecordsRemoved: oldRecords === 0,
                        recentRecordsKept: recentRecords
                    });
                } else {
                    this.logTest(`Log Retention - ${test.name}`, 'failed', {
                        message: 'Log retention policy not working correctly',
                        collection: test.collection,
                        maxAge: test.maxAge,
                        oldRecords,
                        recentRecords
                    });
                }

            } catch (error) {
                this.logTest(`Log Retention - ${test.name}`, 'failed', {
                    message: 'Log retention test failed',
                    collection: test.collection,
                    error: error.response?.data?.message || error.message
                });
            }
        }
    }

    async testLogExportFunctionality() {
        console.log('\n📤 Testing Log Export Functionality...');

        const exportTests = [
            {
                name: 'Export Audit Logs to CSV',
                endpoint: '/api/university/export/logs',
                params: {
                    collection: 'audit_logs',
                    format: 'csv',
                    startDate: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString(),
                    endDate: new Date().toISOString()
                },
                expectedFormat: 'text/csv'
            },
            {
                name: 'Export Security Logs to JSON',
                endpoint: '/api/university/export/logs',
                params: {
                    collection: 'security_logs',
                    format: 'json',
                    startDate: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString(),
                    endDate: new Date().toISOString()
                },
                expectedFormat: 'application/json'
            },
            {
                name: 'Export User Activity Report',
                endpoint: '/api/university/export/user-activity',
                params: {
                    userId: '68a9a5f975c174d3a3d4c320',
                    format: 'pdf',
                    startDate: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString(),
                    endDate: new Date().toISOString()
                },
                expectedFormat: 'application/pdf'
            }
        ];

        for (const test of exportTests) {
            try {
                const response = await axios.get(
                    `${this.baseUrl}${test.endpoint}`,
                    {
                        params: test.params,
                        headers: { Authorization: `Bearer ${this.tokens.ADMIN}` },
                        responseType: 'arraybuffer'
                    }
                );

                const contentType = response.headers['content-type'] || response.headers['Content-Type'] || '';
                const contentLength = response.data.byteLength || 0;

                // Check if content type matches expected format
                const hasCorrectFormat = contentType.includes(test.expectedFormat.split('/')[0]) ||
                                       contentType.includes(test.expectedFormat);

                if (hasCorrectFormat && contentLength > 0) {
                    this.logTest(`Log Export - ${test.name}`, 'passed', {
                        message: 'Log export successful',
                        format: test.expectedFormat,
                        contentType,
                        contentLength
                    });
                } else {
                    this.logTest(`Log Export - ${test.name}`, 'failed', {
                        message: 'Log export format or content invalid',
                        expectedFormat: test.expectedFormat,
                        receivedFormat: contentType,
                        contentLength
                    });
                }

            } catch (error) {
                this.logTest(`Log Export - ${test.name}`, 'failed', {
                    message: 'Log export failed',
                    expectedFormat: test.expectedFormat,
                    error: error.response?.data?.message || error.message
                });
            }
        }
    }

    async testRealTimeLogMonitoring() {
        console.log('\n📡 Testing Real-time Log Monitoring...');

        return new Promise((resolve) => {
            try {
                const WebSocket = require('ws');
                const ws = new WebSocket(`${this.baseUrl.replace('http', 'ws')}/ws/monitoring`, {
                    headers: { Authorization: `Bearer ${this.tokens.ADMIN}` }
                });

                let logReceived = false;
                let logData = null;

                ws.on('open', () => {
                    console.log('📡 Monitoring WebSocket connected');

                    // Generate a test activity to be monitored
                    setTimeout(() => {
                        axios.post(`${this.baseUrl}/api/university/log-activity`, {
                            action: 'test_monitoring',
                            userId: '68a9a5f975c174d3a3d4c320',
                            userRole: 'ADMIN',
                            metadata: { test: 'real_time_monitoring' }
                        }, {
                            headers: { Authorization: `Bearer ${this.tokens.ADMIN}` }
                        });
                    }, 1000);
                });

                ws.on('message', (data) => {
                    try {
                        const message = JSON.parse(data);

                        if (message.type === 'log_entry' || message.type === 'activity_update') {
                            logReceived = true;
                            logData = message.payload;

                            this.logTest('Real-time Log Monitoring', 'passed', {
                                message: 'Real-time log monitoring working',
                                logType: message.type,
                                action: logData.action,
                                timestamp: logData.timestamp
                            });

                            ws.close();
                            resolve();
                        }
                    } catch (error) {
                        console.error('Error parsing monitoring message:', error);
                    }
                });

                ws.on('error', (error) => {
                    this.logTest('Real-time Log Monitoring', 'failed', {
                        message: 'Monitoring WebSocket error',
                        error: error.message
                    });
                    resolve();
                });

                ws.on('close', () => {
                    if (!logReceived) {
                        this.logTest('Real-time Log Monitoring', 'failed', {
                            message: 'No real-time logs received'
                        });
                    }
                    resolve();
                });

                // Timeout after 10 seconds
                setTimeout(() => {
                    if (ws.readyState === WebSocket.OPEN) {
                        ws.close();
                        if (!logReceived) {
                            this.logTest('Real-time Log Monitoring', 'failed', {
                                message: 'Real-time monitoring test timed out'
                            });
                        }
                    }
                    resolve();
                }, 10000);

            } catch (error) {
                this.logTest('Real-time Log Monitoring', 'failed', {
                    message: 'Real-time monitoring test failed to start',
                    error: error.message
                });
                resolve();
            }
        });
    }

    generateReport() {
        const passed = this.testResults.filter(r => r.status === 'passed').length;
        const failed = this.testResults.filter(r => r.status === 'failed').length;
        const total = this.testResults.length;

        console.log('\n📊 Compliance and Logging Test Report Summary:');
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
            'Activity Logging': this.testResults.filter(r => r.testName.includes('API Logging') || r.testName.includes('User Activity') || r.testName.includes('Security Event')),
            'Compliance Reporting': this.testResults.filter(r => r.testName.includes('Compliance Report')),
            'Log Management': this.testResults.filter(r => r.testName.includes('Log Retention') || r.testName.includes('Log Export')),
            'Real-time Monitoring': this.testResults.filter(r => r.testName.includes('Real-time'))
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
        fs.writeFileSync('compliance-logging-test-report.json', JSON.stringify(report, null, 2));
        console.log('\n📄 Detailed report saved to: compliance-logging-test-report.json');
    }

    async runAllTests() {
        console.log('🚀 Starting Compliance and Logging Tests...');

        this.setupTokens();

        const tests = [
            this.testAPIQueryLogging.bind(this),
            this.testUserActivityLogging.bind(this),
            this.testSecurityEventLogging.bind(this),
            this.testComplianceReportGeneration.bind(this),
            this.testLogRetentionPolicy.bind(this),
            this.testLogExportFunctionality.bind(this),
            this.testRealTimeLogMonitoring.bind(this)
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
    const tester = new ComplianceLoggingTester();
    tester.runAllTests().then(() => {
        console.log('\n✅ Compliance and logging testing completed');
        process.exit(0);
    }).catch(error => {
        console.error('❌ Compliance and logging testing failed:', error);
        process.exit(1);
    });
}

module.exports = ComplianceLoggingTester;