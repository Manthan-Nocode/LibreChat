const axios = require('axios');
const { MongoClient } = require('mongodb');
const jwt = require('jsonwebtoken');
const { performance } = require('perf_hooks');
const fs = require('fs');

class UniversityFeaturesTester {
    constructor(baseUrl = 'http://localhost:3080') {
        this.baseUrl = baseUrl;
        this.testResults = [];
        this.mongoClient = null;
        this.db = null;
        this.tokens = {};
        this.testData = {};
    }

    async initialize() {
        try {
            // Connect to MongoDB
            this.mongoClient = new MongoClient(process.env.MONGODB_URI || 'mongodb://localhost:27017');
            await this.mongoClient.connect();
            this.db = this.mongoClient.db('librechat');
            console.log('✅ Connected to MongoDB for university features tests');

            // Generate test tokens
            this.generateTokens();

            // Setup test data
            await this.setupTestData();
        } catch (error) {
            console.error('❌ Failed to initialize university features tester:', error);
            process.exit(1);
        }
    }

    async cleanup() {
        if (this.mongoClient) {
            // Clean up test data
            await this.cleanupTestData();
            await this.mongoClient.close();
        }
    }

    generateTokens() {
        const roles = ['STUDENT', 'FACULTY', 'ADMIN', 'SUPER_ADMIN'];
        roles.forEach(role => {
            this.tokens[role] = jwt.sign({
                id: '68a9a5f975c174d3a3d4c320',
                username: 'elena.rodriguez',
                provider: 'local',
                email: 'elena.rodriguez@extensionlabs.edu',
                role
            }, process.env.JWT_SECRET || 'your-secret-key', { expiresIn: '1h' });
        });
    }

    async setupTestData() {
        // Create test departments
        this.testData.departments = [
            {
                _id: new ObjectId(),
                name: 'Computer Science',
                code: 'CS',
                budget: 100000,
                facultyCount: 25,
                studentCount: 450,
                description: 'Computer Science Department'
            },
            {
                _id: new ObjectId(),
                name: 'Engineering',
                code: 'ENG',
                budget: 150000,
                facultyCount: 35,
                studentCount: 600,
                description: 'Engineering Department'
            },
            {
                _id: new ObjectId(),
                name: 'Mathematics',
                code: 'MATH',
                budget: 75000,
                facultyCount: 15,
                studentCount: 250,
                description: 'Mathematics Department'
            }
        ];

        // Create test budgets
        this.testData.budgets = {
            'Computer Science': {
                totalBudget: 100000,
                allocatedBudget: 75000,
                remainingBudget: 25000,
                expenses: [
                    { category: 'Equipment', amount: 30000, date: new Date('2024-01-15') },
                    { category: 'Salaries', amount: 40000, date: new Date('2024-01-01') },
                    { category: 'Supplies', amount: 5000, date: new Date('2024-01-10') }
                ]
            },
            'Engineering': {
                totalBudget: 150000,
                allocatedBudget: 120000,
                remainingBudget: 30000,
                expenses: [
                    { category: 'Equipment', amount: 50000, date: new Date('2024-01-15') },
                    { category: 'Salaries', amount: 60000, date: new Date('2024-01-01') },
                    { category: 'Research', amount: 10000, date: new Date('2024-01-20') }
                ]
            }
        };

        // Create test quotas
        this.testData.quotas = {
            daily: 1000,
            monthly: 30000,
            currentUsage: {
                daily: 250,
                monthly: 7500
            },
            resetDates: {
                daily: new Date(Date.now() + 24 * 60 * 60 * 1000),
                monthly: new Date(new Date().getFullYear(), new Date().getMonth() + 1, 1)
            }
        };
    }

    async cleanupTestData() {
        // Clean up any test data created during tests
        try {
            await this.db.collection('departments').deleteMany({
                name: { $in: ['Test Department', 'Temporary Department'] }
            });
            await this.db.collection('budgets').deleteMany({
                department: { $in: ['Test Department', 'Temporary Department'] }
            });
        } catch (error) {
            console.error('Error cleaning up test data:', error);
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

    // Budget Management Tests
    async testBudgetCreation() {
        console.log('\n💰 Testing Budget Creation...');

        try {
            const budgetPayload = {
                department: 'Test Department',
                totalBudget: 50000,
                allocatedBudget: 40000,
                fiscalYear: '2024',
                description: 'Test department budget'
            };

            const result = await this.makeRequest(
                'POST',
                '/api/university/budget/create',
                budgetPayload,
                this.tokens.ADMIN
            );

            this.logTest('Budget Creation', 'passed', {
                message: 'Budget created successfully',
                budgetId: result.data?.budgetId,
                totalBudget: budgetPayload.totalBudget
            });
        } catch (error) {
            this.logTest('Budget Creation', 'failed', {
                message: 'Budget creation failed',
                error: error.response?.data?.message || error.message
            });
        }
    }

    async testBudgetRetrieval() {
        console.log('\n📊 Testing Budget Retrieval...');

        try {
            const result = await this.makeRequest(
                'GET',
                '/api/university/budget',
                null,
                this.tokens.ADMIN
            );

            this.logTest('Budget Retrieval', 'passed', {
                message: 'Budget data retrieved successfully',
                departmentCount: Object.keys(result.data?.departments || {}).length,
                totalBudget: result.data?.totalBudget
            });
        } catch (error) {
            this.logTest('Budget Retrieval', 'failed', {
                message: 'Budget retrieval failed',
                error: error.response?.data?.message || error.message
            });
        }
    }

    async testBudgetUpdates() {
        console.log('\n🔄 Testing Budget Updates...');

        const updateTests = [
            {
                name: 'Budget Allocation Update',
                payload: {
                    department: 'Computer Science',
                    allocatedBudget: 80000,
                    reason: 'Additional funding for research'
                }
            },
            {
                name: 'Budget Increase',
                payload: {
                    department: 'Engineering',
                    totalBudget: 175000,
                    reason: 'Budget increase approval'
                }
            },
            {
                name: 'Budget Expense',
                payload: {
                    department: 'Computer Science',
                    expense: {
                        category: 'Software',
                        amount: 5000,
                        description: 'Educational software licenses'
                    }
                }
            }
        ];

        for (const test of updateTests) {
            try {
                const result = await this.makeRequest(
                    'POST',
                    '/api/university/budget/update',
                    test.payload,
                    this.tokens.ADMIN
                );

                this.logTest(`Budget Update - ${test.name}`, 'passed', {
                    message: 'Budget updated successfully',
                    department: test.payload.department
                });
            } catch (error) {
                this.logTest(`Budget Update - ${test.name}`, 'failed', {
                    message: 'Budget update failed',
                    error: error.response?.data?.message || error.message
                });
            }
        }
    }

    async testBudgetValidation() {
        console.log('\n✅ Testing Budget Validation...');

        const validationTests = [
            {
                name: 'Valid Budget Allocation',
                payload: {
                    department: 'Mathematics',
                    allocatedBudget: 60000,
                    totalBudget: 75000
                },
                shouldPass: true
            },
            {
                name: 'Exceed Total Budget',
                payload: {
                    department: 'Mathematics',
                    allocatedBudget: 80000,
                    totalBudget: 75000
                },
                shouldPass: false
            },
            {
                name: 'Negative Budget',
                payload: {
                    department: 'Mathematics',
                    allocatedBudget: -1000,
                    totalBudget: 75000
                },
                shouldPass: false
            },
            {
                name: 'Zero Budget',
                payload: {
                    department: 'Mathematics',
                    allocatedBudget: 0,
                    totalBudget: 0
                },
                shouldPass: false
            },
            {
                name: 'Missing Department',
                payload: {
                    allocatedBudget: 50000,
                    totalBudget: 75000
                },
                shouldPass: false
            }
        ];

        for (const test of validationTests) {
            try {
                const result = await this.makeRequest(
                    'POST',
                    '/api/university/budget/validate',
                    test.payload,
                    this.tokens.ADMIN
                );

                if (test.shouldPass === result.data?.valid) {
                    this.logTest(`Budget Validation - ${test.name}`, 'passed', {
                        message: test.shouldPass ? 'Budget validation passed' : 'Budget properly rejected'
                    });
                } else {
                    this.logTest(`Budget Validation - ${test.name}`, 'failed', {
                        message: 'Budget validation unexpected result'
                    });
                }
            } catch (error) {
                if (!test.shouldPass) {
                    this.logTest(`Budget Validation - ${test.name}`, 'passed', {
                        message: 'Budget properly rejected',
                        error: error.response?.data?.message
                    });
                } else {
                    this.logTest(`Budget Validation - ${test.name}`, 'failed', {
                        message: 'Valid budget was rejected',
                        error: error.response?.data?.message
                    });
                }
            }
        }
    }

    // Department Management Tests
    async testDepartmentCreation() {
        console.log('\n🏛️ Testing Department Creation...');

        try {
            const departmentPayload = {
                name: 'Test Department',
                code: 'TEST',
                description: 'Test department for testing',
                head: 'Dr. Test Professor',
                budget: 50000,
                facultyCount: 10,
                studentCount: 150
            };

            const result = await this.makeRequest(
                'POST',
                '/api/university/departments/create',
                departmentPayload,
                this.tokens.ADMIN
            );

            this.logTest('Department Creation', 'passed', {
                message: 'Department created successfully',
                departmentId: result.data?.departmentId,
                name: departmentPayload.name
            });
        } catch (error) {
            this.logTest('Department Creation', 'failed', {
                message: 'Department creation failed',
                error: error.response?.data?.message || error.message
            });
        }
    }

    async testDepartmentRetrieval() {
        console.log('\n📋 Testing Department Retrieval...');

        try {
            const result = await this.makeRequest(
                'GET',
                '/api/university/departments',
                null,
                this.tokens.FACULTY
            );

            this.logTest('Department Retrieval', 'passed', {
                message: 'Departments retrieved successfully',
                count: result.data?.departments?.length || 0,
                totalBudget: result.data?.totalBudget
            });
        } catch (error) {
            this.logTest('Department Retrieval', 'failed', {
                message: 'Department retrieval failed',
                error: error.response?.data?.message || error.message
            });
        }
    }

    async testDepartmentUpdates() {
        console.log('\n🔄 Testing Department Updates...');

        const updateTests = [
            {
                name: 'Department Budget Update',
                payload: {
                    department: 'Computer Science',
                    budget: 110000,
                    reason: 'Budget increase for new program'
                }
            },
            {
                name: 'Department Faculty Update',
                payload: {
                    department: 'Engineering',
                    facultyCount: 40,
                    reason: 'New faculty hires'
                }
            },
            {
                name: 'Department Student Update',
                payload: {
                    department: 'Mathematics',
                    studentCount: 300,
                    reason: 'Increased enrollment'
                }
            }
        ];

        for (const test of updateTests) {
            try {
                const result = await this.makeRequest(
                    'POST',
                    '/api/university/departments/update',
                    test.payload,
                    this.tokens.ADMIN
                );

                this.logTest(`Department Update - ${test.name}`, 'passed', {
                    message: 'Department updated successfully',
                    department: test.payload.department
                });
            } catch (error) {
                this.logTest(`Department Update - ${test.name}`, 'failed', {
                    message: 'Department update failed',
                    error: error.response?.data?.message || error.message
                });
            }
        }
    }

    // Quota Management Tests
    async testQuotaRetrieval() {
        console.log('\n📊 Testing Quota Retrieval...');

        try {
            const result = await this.makeRequest(
                'GET',
                '/api/university/quota',
                null,
                this.tokens.ADMIN
            );

            this.logTest('Quota Retrieval', 'passed', {
                message: 'Quota data retrieved successfully',
                dailyLimit: result.data?.dailyLimit,
                monthlyLimit: result.data?.monthlyLimit,
                dailyUsage: result.data?.currentUsage?.daily,
                monthlyUsage: result.data?.currentUsage?.monthly
            });
        } catch (error) {
            this.logTest('Quota Retrieval', 'failed', {
                message: 'Quota retrieval failed',
                error: error.response?.data?.message || error.message
            });
        }
    }

    async testQuotaValidation() {
        console.log('\n✅ Testing Quota Validation...');

        const validationTests = [
            {
                name: 'Valid Quota Request',
                payload: {
                    userId: '68a9a5f975c174d3a3d4c320',
                    endpoint: '/api/chat',
                    cost: 100,
                    timestamp: Date.now()
                },
                shouldPass: true
            },
            {
                name: 'Exceed Daily Quota',
                payload: {
                    userId: '68a9a5f975c174d3a3d4c320',
                    endpoint: '/api/chat',
                    cost: 1000,
                    timestamp: Date.now()
                },
                shouldPass: false
            },
            {
                name: 'Exceed Monthly Quota',
                payload: {
                    userId: '68a9a5f975c174d3a3d4c320',
                    endpoint: '/api/chat',
                    cost: 30000,
                    timestamp: Date.now()
                },
                shouldPass: false
            },
            {
                name: 'Zero Cost Request',
                payload: {
                    userId: '68a9a5f975c174d3a3d4c320',
                    endpoint: '/api/chat',
                    cost: 0,
                    timestamp: Date.now()
                },
                shouldPass: true
            },
            {
                name: 'Negative Cost Request',
                payload: {
                    userId: '68a9a5f975c174d3a3d4c320',
                    endpoint: '/api/chat',
                    cost: -100,
                    timestamp: Date.now()
                },
                shouldPass: false
            }
        ];

        for (const test of validationTests) {
            try {
                const result = await this.makeRequest(
                    'POST',
                    '/api/university/quota/validate',
                    test.payload,
                    this.tokens.ADMIN
                );

                if (test.shouldPass === result.data?.allowed) {
                    this.logTest(`Quota Validation - ${test.name}`, 'passed', {
                        message: test.shouldPass ? 'Quota validation passed' : 'Quota properly rejected'
                    });
                } else {
                    this.logTest(`Quota Validation - ${test.name}`, 'failed', {
                        message: 'Quota validation unexpected result'
                    });
                }
            } catch (error) {
                if (!test.shouldPass) {
                    this.logTest(`Quota Validation - ${test.name}`, 'passed', {
                        message: 'Quota properly rejected',
                        error: error.response?.data?.message
                    });
                } else {
                    this.logTest(`Quota Validation - ${test.name}`, 'failed', {
                        message: 'Valid quota request was rejected',
                        error: error.response?.data?.message
                    });
                }
            }
        }
    }

    async testQuotaUpdates() {
        console.log('\n🔄 Testing Quota Updates...');

        const updateTests = [
            {
                name: 'Update Daily Quota',
                payload: {
                    userId: '68a9a5f975c174d3a3d4c320',
                    dailyLimit: 1500,
                    reason: 'Increased daily quota for research'
                }
            },
            {
                name: 'Update Monthly Quota',
                payload: {
                    userId: '68a9a5f975c174d3a3d4c320',
                    monthlyLimit: 45000,
                    reason: 'Increased monthly quota for special project'
                }
            },
            {
                name: 'Reset Usage',
                payload: {
                    userId: '68a9a5f975c174d3a3d4c320',
                    resetUsage: true,
                    reason: 'Usage reset for new billing period'
                }
            }
        ];

        for (const test of updateTests) {
            try {
                const result = await this.makeRequest(
                    'POST',
                    '/api/university/quota/update',
                    test.payload,
                    this.tokens.ADMIN
                );

                this.logTest(`Quota Update - ${test.name}`, 'passed', {
                    message: 'Quota updated successfully',
                    userId: test.payload.userId
                });
            } catch (error) {
                this.logTest(`Quota Update - ${test.name}`, 'failed', {
                    message: 'Quota update failed',
                    error: error.response?.data?.message || error.message
                });
            }
        }
    }

    // User Management Tests
    async testUserRetrieval() {
        console.log('\n👥 Testing User Retrieval...');

        try {
            const result = await this.makeRequest(
                'GET',
                '/api/university/users',
                null,
                this.tokens.ADMIN
            );

            this.logTest('User Retrieval', 'passed', {
                message: 'Users retrieved successfully',
                totalCount: result.data?.totalCount,
                activeUsers: result.data?.activeUsers,
                departmentDistribution: result.data?.departmentDistribution
            });
        } catch (error) {
            this.logTest('User Retrieval', 'failed', {
                message: 'User retrieval failed',
                error: error.response?.data?.message || error.message
            });
        }
    }

    async testUserRoleUpdates() {
        console.log('\n🔄 Testing User Role Updates...');

        const roleUpdateTests = [
            {
                name: 'Promote to Faculty',
                payload: {
                    userId: '68a9a5f975c174d3a3d4c320',
                    newRole: 'FACULTY',
                    reason: 'Promotion to faculty position'
                }
            },
            {
                name: 'Promote to Admin',
                payload: {
                    userId: '68a9a5f975c174d3a3d4c320',
                    newRole: 'ADMIN',
                    reason: 'Promotion to admin position'
                }
            },
            {
                name: 'Demote to Student',
                payload: {
                    userId: '68a9a5f975c174d3a3d4c320',
                    newRole: 'STUDENT',
                    reason: 'Role demotion'
                }
            }
        ];

        for (const test of roleUpdateTests) {
            try {
                const result = await this.makeRequest(
                    'POST',
                    '/api/university/users/update-role',
                    test.payload,
                    this.tokens.SUPER_ADMIN
                );

                this.logTest(`Role Update - ${test.name}`, 'passed', {
                    message: 'User role updated successfully',
                    userId: test.payload.userId,
                    newRole: test.payload.newRole
                });
            } catch (error) {
                this.logTest(`Role Update - ${test.name}`, 'failed', {
                    message: 'User role update failed',
                    error: error.response?.data?.message || error.message
                });
            }
        }
    }

    // Analytics Tests
    async testAnalyticsRetrieval() {
        console.log('\n📈 Testing Analytics Retrieval...');

        try {
            const result = await this.makeRequest(
                'GET',
                '/api/university/analytics',
                null,
                this.tokens.ADMIN
            );

            this.logTest('Analytics Retrieval', 'passed', {
                message: 'Analytics data retrieved successfully',
                totalBudget: result.data?.totalBudget,
                totalUsers: result.data?.totalUsers,
                activeDepartments: result.data?.activeDepartments,
                apiCalls: result.data?.apiCalls
            });
        } catch (error) {
            this.logTest('Analytics Retrieval', 'failed', {
                message: 'Analytics retrieval failed',
                error: error.response?.data?.message || error.message
            });
        }
    }

    async testDepartmentAnalytics() {
        console.log('\n📊 Testing Department Analytics...');

        const departments = ['Computer Science', 'Engineering', 'Mathematics'];

        for (const department of departments) {
            try {
                const result = await this.makeRequest(
                    'GET',
                    `/api/university/analytics/department/${encodeURIComponent(department)}`,
                    null,
                    this.tokens.ADMIN
                );

                this.logTest(`Department Analytics - ${department}`, 'passed', {
                    message: 'Department analytics retrieved successfully',
                    department,
                    budgetUtilization: result.data?.budgetUtilization,
                    userCount: result.data?.userCount
                });
            } catch (error) {
                this.logTest(`Department Analytics - ${department}`, 'failed', {
                    message: 'Department analytics retrieval failed',
                    error: error.response?.data?.message || error.message
                });
            }
        }
    }

    // Helper method for making API requests
    async makeRequest(method, endpoint, data, token) {
        const config = {
            method,
            url: `${this.baseUrl}${endpoint}`,
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            }
        };

        if (data) {
            config.data = data;
        }

        const startTime = performance.now();
        const response = await axios(config);
        const endTime = performance.now();
        const responseTime = endTime - startTime;

        response.responseTime = responseTime;
        return response;
    }

    generateReport() {
        const passed = this.testResults.filter(r => r.status === 'passed').length;
        const failed = this.testResults.filter(r => r.status === 'failed').length;
        const total = this.testResults.length;

        console.log('\n📋 University Features Test Report Summary:');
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
            'Budget Management': this.testResults.filter(r => r.testName.includes('Budget')),
            'Department Management': this.testResults.filter(r => r.testName.includes('Department')),
            'Quota Management': this.testResults.filter(r => r.testName.includes('Quota')),
            'User Management': this.testResults.filter(r => r.testName.includes('User')),
            'Analytics': this.testResults.filter(r => r.testName.includes('Analytics'))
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

        fs.writeFileSync('university-features-test-report.json', JSON.stringify(report, null, 2));
        console.log('\n📄 Detailed report saved to: university-features-test-report.json');
    }

    async runAllTests() {
        console.log('🚀 Starting University Features Tests...');

        const tests = [
            this.testBudgetCreation.bind(this),
            this.testBudgetRetrieval.bind(this),
            this.testBudgetUpdates.bind(this),
            this.testBudgetValidation.bind(this),
            this.testDepartmentCreation.bind(this),
            this.testDepartmentRetrieval.bind(this),
            this.testDepartmentUpdates.bind(this),
            this.testQuotaRetrieval.bind(this),
            this.testQuotaValidation.bind(this),
            this.testQuotaUpdates.bind(this),
            this.testUserRetrieval.bind(this),
            this.testUserRoleUpdates.bind(this),
            this.testAnalyticsRetrieval.bind(this),
            this.testDepartmentAnalytics.bind(this)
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
    const tester = new UniversityFeaturesTester();
    tester.runAllTests().then(() => {
        console.log('\n✅ University features test execution completed');
        process.exit(0);
    }).catch(error => {
        console.error('❌ University features test execution failed:', error);
        process.exit(1);
    });
}

module.exports = UniversityFeaturesTester;