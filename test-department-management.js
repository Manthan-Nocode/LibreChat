const axios = require('axios');
const jwt = require('jsonwebtoken');
const { MongoClient } = require('mongodb');
const { ObjectId } = require('mongodb');

class DepartmentManagementTester {
    constructor(baseUrl = 'http://localhost:3080') {
        this.baseUrl = baseUrl;
        this.testResults = [];
        this.tokens = {};
        this.mongoClient = null;
        this.db = null;
        this.testDepartments = [];
    }

    async initialize() {
        try {
            // Connect to MongoDB
            this.mongoClient = new MongoClient(process.env.MONGODB_URI || 'mongodb://localhost:27017');
            await this.mongoClient.connect();
            this.db = this.mongoClient.db('librechat');
            console.log('✅ Connected to MongoDB for department testing');
        } catch (error) {
            console.error('❌ Failed to initialize department tester:', error);
            process.exit(1);
        }
    }

    async cleanup() {
        if (this.mongoClient && this.testDepartments.length > 0) {
            try {
                // Clean up test departments
                await this.db.collection('departments').deleteMany({
                    name: { $in: ['Test Department', 'Auto-Enrollment Test Dept', 'CRUD Test Department'] }
                });
            } catch (error) {
                console.error('Error cleaning up test departments:', error);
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

    // Department CRUD Operations
    async testDepartmentCreation() {
        console.log('\n🏛️ Testing Department Creation...');

        const createTests = [
            {
                name: 'Valid Department Creation',
                payload: {
                    name: 'Test Department',
                    code: 'TEST',
                    description: 'Test department for CRUD operations',
                    head: 'Dr. Test Professor',
                    budget: 75000,
                    facultyCount: 12,
                    studentCount: 180,
                    emailDomain: 'test.edu',
                    autoEnrollment: true
                },
                expectedSuccess: true
            },
            {
                name: 'Department Creation - Missing Required Fields',
                payload: {
                    name: 'Incomplete Department'
                    // Missing code, description, etc.
                },
                expectedSuccess: false
            },
            {
                name: 'Department Creation - Invalid Budget',
                payload: {
                    name: 'Invalid Budget Department',
                    code: 'INV',
                    description: 'Department with invalid budget',
                    budget: -1000,
                    facultyCount: 5,
                    studentCount: 50
                },
                expectedSuccess: false
            },
            {
                name: 'Department Creation - Duplicate Code',
                payload: {
                    name: 'Duplicate Code Department',
                    code: 'CS', // Assuming CS already exists
                    description: 'Department with duplicate code',
                    budget: 50000,
                    facultyCount: 8,
                    studentCount: 120
                },
                expectedSuccess: false
            }
        ];

        for (const test of createTests) {
            try {
                const response = await axios.post(
                    `${this.baseUrl}/api/university/departments`,
                    test.payload,
                    {
                        headers: {
                            Authorization: `Bearer ${this.tokens.ADMIN}`,
                            'Content-Type': 'application/json'
                        }
                    }
                );

                if (test.expectedSuccess) {
                    this.testDepartments.push(test.payload.name);
                    this.logTest(`Department Creation - ${test.name}`, 'passed', {
                        message: 'Department created successfully',
                        departmentId: response.data?.departmentId,
                        name: test.payload.name
                    });
                } else {
                    this.logTest(`Department Creation - ${test.name}`, 'failed', {
                        message: 'Expected failure but department was created',
                        response: response.data
                    });
                }

            } catch (error) {
                if (!test.expectedSuccess) {
                    this.logTest(`Department Creation - ${test.name}`, 'passed', {
                        message: 'Department creation properly rejected',
                        status: error.response?.status,
                        error: error.response?.data?.message
                    });
                } else {
                    this.logTest(`Department Creation - ${test.name}`, 'failed', {
                        message: 'Valid department creation failed',
                        error: error.response?.data?.message || error.message
                    });
                }
            }
        }
    }

    async testDepartmentRetrieval() {
        console.log('\n📋 Testing Department Retrieval...');

        const retrievalTests = [
            {
                name: 'Get All Departments',
                endpoint: '/api/university/departments',
                method: 'GET',
                role: 'FACULTY'
            },
            {
                name: 'Get Department by ID',
                endpoint: '/api/university/departments/id',
                method: 'GET',
                role: 'STUDENT',
                params: { id: 'test-department-id' }
            },
            {
                name: 'Get Department by Code',
                endpoint: '/api/university/departments/code/CS',
                method: 'GET',
                role: 'FACULTY'
            }
        ];

        for (const test of retrievalTests) {
            try {
                const config = {
                    method: test.method,
                    url: `${this.baseUrl}${test.endpoint}`,
                    headers: {
                        Authorization: `Bearer ${this.tokens[test.role]}`
                    }
                };

                if (test.params) {
                    config.params = test.params;
                }

                const response = await axios(config);

                this.logTest(`Department Retrieval - ${test.name}`, 'passed', {
                    message: 'Department data retrieved successfully',
                    status: response.status,
                    departmentCount: Array.isArray(response.data?.departments) ? response.data.departments.length : 'N/A'
                });

            } catch (error) {
                this.logTest(`Department Retrieval - ${test.name}`, 'failed', {
                    message: 'Department retrieval failed',
                    error: error.response?.data?.message || error.message,
                    status: error.response?.status
                });
            }
        }
    }

    async testDepartmentUpdate() {
        console.log('\n🔄 Testing Department Updates...');

        const updateTests = [
            {
                name: 'Update Department Budget',
                payload: {
                    department: 'Test Department',
                    updates: {
                        budget: 85000,
                        reason: 'Budget increase for new programs'
                    }
                },
                expectedSuccess: true
            },
            {
                name: 'Update Department Head',
                payload: {
                    department: 'Test Department',
                    updates: {
                        head: 'Dr. New Professor',
                        reason: 'Department head change'
                    }
                },
                expectedSuccess: true
            },
            {
                name: 'Update Department Statistics',
                payload: {
                    department: 'Test Department',
                    updates: {
                        facultyCount: 15,
                        studentCount: 200,
                        reason: 'Updated enrollment numbers'
                    }
                },
                expectedSuccess: true
            },
            {
                name: 'Update Department - Invalid Data',
                payload: {
                    department: 'Test Department',
                    updates: {
                        budget: -5000,
                        reason: 'Invalid budget update'
                    }
                },
                expectedSuccess: false
            },
            {
                name: 'Update Non-existent Department',
                payload: {
                    department: 'Non-existent Department',
                    updates: {
                        budget: 50000
                    }
                },
                expectedSuccess: false
            }
        ];

        for (const test of updateTests) {
            try {
                const response = await axios.put(
                    `${this.baseUrl}/api/university/departments`,
                    test.payload,
                    {
                        headers: {
                            Authorization: `Bearer ${this.tokens.ADMIN}`,
                            'Content-Type': 'application/json'
                        }
                    }
                );

                if (test.expectedSuccess) {
                    this.logTest(`Department Update - ${test.name}`, 'passed', {
                        message: 'Department updated successfully',
                        department: test.payload.department,
                        updates: test.payload.updates
                    });
                } else {
                    this.logTest(`Department Update - ${test.name}`, 'failed', {
                        message: 'Expected failure but update succeeded',
                        response: response.data
                    });
                }

            } catch (error) {
                if (!test.expectedSuccess) {
                    this.logTest(`Department Update - ${test.name}`, 'passed', {
                        message: 'Department update properly rejected',
                        status: error.response?.status,
                        error: error.response?.data?.message
                    });
                } else {
                    this.logTest(`Department Update - ${test.name}`, 'failed', {
                        message: 'Valid department update failed',
                        error: error.response?.data?.message || error.message
                    });
                }
            }
        }
    }

    async testDepartmentDeletion() {
        console.log('\n🗑️ Testing Department Deletion...');

        const deletionTests = [
            {
                name: 'Delete Test Department',
                department: 'CRUD Test Department',
                setup: async () => {
                    // Create a department to delete
                    try {
                        await axios.post(
                            `${this.baseUrl}/api/university/departments`,
                            {
                                name: 'CRUD Test Department',
                                code: 'CRUD',
                                description: 'Department for deletion testing',
                                budget: 25000,
                                facultyCount: 3,
                                studentCount: 30
                            },
                            {
                                headers: {
                                    Authorization: `Bearer ${this.tokens.ADMIN}`,
                                    'Content-Type': 'application/json'
                                }
                            }
                        );
                    } catch (error) {
                        console.log('Setup for deletion test failed:', error.message);
                    }
                },
                expectedSuccess: true
            },
            {
                name: 'Delete Non-existent Department',
                department: 'Non-existent Department',
                expectedSuccess: false
            },
            {
                name: 'Delete Department with Active Users',
                department: 'Test Department', // Assuming this has users
                expectedSuccess: false
            }
        ];

        for (const test of deletionTests) {
            try {
                // Setup if required
                if (test.setup) {
                    await test.setup();
                }

                const response = await axios.delete(
                    `${this.baseUrl}/api/university/departments/${encodeURIComponent(test.department)}`,
                    {
                        headers: {
                            Authorization: `Bearer ${this.tokens.ADMIN}`
                        }
                    }
                );

                if (test.expectedSuccess) {
                    this.logTest(`Department Deletion - ${test.name}`, 'passed', {
                        message: 'Department deleted successfully',
                        department: test.department
                    });
                } else {
                    this.logTest(`Department Deletion - ${test.name}`, 'failed', {
                        message: 'Expected failure but deletion succeeded',
                        response: response.data
                    });
                }

            } catch (error) {
                if (!test.expectedSuccess) {
                    this.logTest(`Department Deletion - ${test.name}`, 'passed', {
                        message: 'Department deletion properly rejected',
                        status: error.response?.status,
                        error: error.response?.data?.message
                    });
                } else {
                    this.logTest(`Department Deletion - ${test.name}`, 'failed', {
                        message: 'Valid department deletion failed',
                        error: error.response?.data?.message || error.message
                    });
                }
            }
        }
    }

    // Auto-enrollment Tests
    async testEmailPatternAutoEnrollment() {
        console.log('\n📧 Testing Email Pattern Auto-enrollment...');

        const enrollmentTests = [
            {
                name: 'Match Email Domain - Student',
                email: 'john.doe@cs.university.edu',
                expectedDepartment: 'Computer Science',
                expectedRole: 'STUDENT'
            },
            {
                name: 'Match Email Domain - Faculty',
                email: 'prof.smith@engineering.university.edu',
                expectedDepartment: 'Engineering',
                expectedRole: 'FACULTY'
            },
            {
                name: 'No Domain Match',
                email: 'user@external.com',
                expectedDepartment: null,
                expectedRole: null
            },
            {
                name: 'Invalid Email Format',
                email: 'invalid-email',
                expectedDepartment: null,
                expectedRole: null
            },
            {
                name: 'Multiple Domain Matches',
                email: 'user@shared.university.edu',
                expectedDepartment: 'Shared', // Or first match
                expectedRole: 'STUDENT'
            }
        ];

        for (const test of enrollmentTests) {
            try {
                const response = await axios.post(
                    `${this.baseUrl}/api/university/departments/auto-enroll`,
                    {
                        email: test.email,
                        username: test.email.split('@')[0]
                    },
                    {
                        headers: {
                            Authorization: `Bearer ${this.tokens.ADMIN}`,
                            'Content-Type': 'application/json'
                        }
                    }
                );

                const { department, role } = response.data || {};

                if ((department === test.expectedDepartment || !test.expectedDepartment) &&
                    (role === test.expectedRole || !test.expectedRole)) {
                    this.logTest(`Auto-enrollment - ${test.name}`, 'passed', {
                        message: 'Email pattern auto-enrollment worked correctly',
                        email: test.email,
                        assignedDepartment: department,
                        assignedRole: role
                    });
                } else {
                    this.logTest(`Auto-enrollment - ${test.name}`, 'failed', {
                        message: 'Auto-enrollment results unexpected',
                        email: test.email,
                        expectedDepartment: test.expectedDepartment,
                        expectedRole: test.expectedRole,
                        receivedDepartment: department,
                        receivedRole: role
                    });
                }

            } catch (error) {
                if (!test.expectedDepartment && !test.expectedRole) {
                    this.logTest(`Auto-enrollment - ${test.name}`, 'passed', {
                        message: 'Auto-enrollment properly rejected for invalid email',
                        email: test.email,
                        error: error.response?.data?.message
                    });
                } else {
                    this.logTest(`Auto-enrollment - ${test.name}`, 'failed', {
                        message: 'Auto-enrollment test failed',
                        email: test.email,
                        error: error.response?.data?.message || error.message
                    });
                }
            }
        }
    }

    async testBulkAutoEnrollment() {
        console.log('\n📊 Testing Bulk Auto-enrollment...');

        const testEmails = [
            'student1@cs.university.edu',
            'student2@engineering.university.edu',
            'faculty1@math.university.edu',
            'external.user@gmail.com',
            'invalid-email-format'
        ];

        try {
            const response = await axios.post(
                `${this.baseUrl}/api/university/departments/bulk-auto-enroll`,
                {
                    emails: testEmails
                },
                {
                    headers: {
                        Authorization: `Bearer ${this.tokens.ADMIN}`,
                        'Content-Type': 'application/json'
                    }
                }
            );

            const { results, summary } = response.data || {};

            if (Array.isArray(results) && results.length === testEmails.length) {
                const successfulEnrollments = results.filter(r => r.department && r.role).length;
                const failedEnrollments = results.filter(r => r.error).length;

                this.logTest('Bulk Auto-enrollment', 'passed', {
                    message: 'Bulk auto-enrollment processed successfully',
                    totalEmails: testEmails.length,
                    successfulEnrollments,
                    failedEnrollments,
                    summary
                });
            } else {
                this.logTest('Bulk Auto-enrollment', 'failed', {
                    message: 'Bulk auto-enrollment response format unexpected',
                    response: response.data
                });
            }

        } catch (error) {
            this.logTest('Bulk Auto-enrollment', 'failed', {
                message: 'Bulk auto-enrollment failed',
                error: error.response?.data?.message || error.message
            });
        }
    }

    async testDepartmentPatternConfiguration() {
        console.log('\n⚙️ Testing Department Pattern Configuration...');

        const configTests = [
            {
                name: 'Add Email Pattern',
                payload: {
                    department: 'Test Department',
                    pattern: '*.test.edu',
                    role: 'STUDENT'
                },
                expectedSuccess: true
            },
            {
                name: 'Update Existing Pattern',
                payload: {
                    department: 'Computer Science',
                    pattern: '*.cs.university.edu',
                    role: 'FACULTY'
                },
                expectedSuccess: true
            },
            {
                name: 'Invalid Pattern Format',
                payload: {
                    department: 'Test Department',
                    pattern: 'invalid-pattern',
                    role: 'STUDENT'
                },
                expectedSuccess: false
            },
            {
                name: 'Pattern for Non-existent Department',
                payload: {
                    department: 'Non-existent Department',
                    pattern: '*.nonexistent.edu',
                    role: 'STUDENT'
                },
                expectedSuccess: false
            }
        ];

        for (const test of configTests) {
            try {
                const response = await axios.post(
                    `${this.baseUrl}/api/university/departments/patterns`,
                    test.payload,
                    {
                        headers: {
                            Authorization: `Bearer ${this.tokens.ADMIN}`,
                            'Content-Type': 'application/json'
                        }
                    }
                );

                if (test.expectedSuccess) {
                    this.logTest(`Pattern Config - ${test.name}`, 'passed', {
                        message: 'Department pattern configured successfully',
                        department: test.payload.department,
                        pattern: test.payload.pattern
                    });
                } else {
                    this.logTest(`Pattern Config - ${test.name}`, 'failed', {
                        message: 'Expected failure but pattern was configured',
                        response: response.data
                    });
                }

            } catch (error) {
                if (!test.expectedSuccess) {
                    this.logTest(`Pattern Config - ${test.name}`, 'passed', {
                        message: 'Pattern configuration properly rejected',
                        status: error.response?.status,
                        error: error.response?.data?.message
                    });
                } else {
                    this.logTest(`Pattern Config - ${test.name}`, 'failed', {
                        message: 'Valid pattern configuration failed',
                        error: error.response?.data?.message || error.message
                    });
                }
            }
        }
    }

    async testDepartmentStatistics() {
        console.log('\n📈 Testing Department Statistics...');

        const statsTests = [
            {
                name: 'Get Department Overview Statistics',
                endpoint: '/api/university/departments/statistics',
                method: 'GET',
                role: 'ADMIN'
            },
            {
                name: 'Get Department Budget Statistics',
                endpoint: '/api/university/departments/statistics/budget',
                method: 'GET',
                role: 'FACULTY'
            },
            {
                name: 'Get Department Enrollment Statistics',
                endpoint: '/api/university/departments/statistics/enrollment',
                method: 'GET',
                role: 'ADMIN'
            }
        ];

        for (const test of statsTests) {
            try {
                const response = await axios({
                    method: test.method,
                    url: `${this.baseUrl}${test.endpoint}`,
                    headers: {
                        Authorization: `Bearer ${this.tokens[test.role]}`
                    }
                });

                this.logTest(`Department Statistics - ${test.name}`, 'passed', {
                    message: 'Department statistics retrieved successfully',
                    status: response.status,
                    hasData: !!response.data
                });

            } catch (error) {
                this.logTest(`Department Statistics - ${test.name}`, 'failed', {
                    message: 'Department statistics retrieval failed',
                    error: error.response?.data?.message || error.message,
                    status: error.response?.status
                });
            }
        }
    }

    async testDepartmentAccessControl() {
        console.log('\n🔐 Testing Department Access Control...');

        const accessTests = [
            {
                name: 'Student Access - Read Only',
                role: 'STUDENT',
                operation: 'GET',
                endpoint: '/api/university/departments',
                expectedSuccess: true
            },
            {
                name: 'Student Access - Create Department',
                role: 'STUDENT',
                operation: 'POST',
                endpoint: '/api/university/departments',
                expectedSuccess: false
            },
            {
                name: 'Faculty Access - Read Only',
                role: 'FACULTY',
                operation: 'GET',
                endpoint: '/api/university/departments',
                expectedSuccess: true
            },
            {
                name: 'Faculty Access - Update Department',
                role: 'FACULTY',
                operation: 'PUT',
                endpoint: '/api/university/departments',
                expectedSuccess: false
            },
            {
                name: 'Admin Access - Full Access',
                role: 'ADMIN',
                operation: 'POST',
                endpoint: '/api/university/departments',
                expectedSuccess: true
            },
            {
                name: 'Admin Access - Delete Department',
                role: 'ADMIN',
                operation: 'DELETE',
                endpoint: '/api/university/departments/TestDepartment',
                expectedSuccess: true
            }
        ];

        for (const test of accessTests) {
            try {
                const config = {
                    method: test.operation,
                    url: `${this.baseUrl}${test.endpoint}`,
                    headers: {
                        Authorization: `Bearer ${this.tokens[test.role]}`
                    }
                };

                if (test.operation === 'POST' || test.operation === 'PUT') {
                    config.data = {
                        name: 'Test Department',
                        code: 'TEST',
                        description: 'Test department'
                    };
                    config.headers['Content-Type'] = 'application/json';
                }

                const response = await axios(config);

                if (test.expectedSuccess) {
                    this.logTest(`Access Control - ${test.name}`, 'passed', {
                        message: 'Access granted as expected',
                        role: test.role,
                        operation: test.operation
                    });
                } else {
                    this.logTest(`Access Control - ${test.name}`, 'failed', {
                        message: 'Access granted when it should be denied',
                        role: test.role,
                        operation: test.operation,
                        status: response.status
                    });
                }

            } catch (error) {
                if (!test.expectedSuccess) {
                    this.logTest(`Access Control - ${test.name}`, 'passed', {
                        message: 'Access properly denied',
                        role: test.role,
                        operation: test.operation,
                        status: error.response?.status,
                        error: error.response?.data?.message
                    });
                } else {
                    this.logTest(`Access Control - ${test.name}`, 'failed', {
                        message: 'Access denied when it should be granted',
                        role: test.role,
                        operation: test.operation,
                        error: error.response?.data?.message || error.message
                    });
                }
            }
        }
    }

    generateReport() {
        const passed = this.testResults.filter(r => r.status === 'passed').length;
        const failed = this.testResults.filter(r => r.status === 'failed').length;
        const total = this.testResults.length;

        console.log('\n📊 Department Management Test Report Summary:');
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
            'CRUD Operations': this.testResults.filter(r => r.testName.includes('Creation') ||
                r.testName.includes('Retrieval') || r.testName.includes('Update') || r.testName.includes('Deletion')),
            'Auto-enrollment': this.testResults.filter(r => r.testName.includes('Auto-enrollment') ||
                r.testName.includes('Pattern')),
            'Access Control': this.testResults.filter(r => r.testName.includes('Access Control')),
            'Statistics': this.testResults.filter(r => r.testName.includes('Statistics'))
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
        fs.writeFileSync('department-management-test-report.json', JSON.stringify(report, null, 2));
        console.log('\n📄 Detailed report saved to: department-management-test-report.json');
    }

    async runAllTests() {
        console.log('🚀 Starting Department Management Tests...');

        this.setupTokens();

        const tests = [
            this.testDepartmentCreation.bind(this),
            this.testDepartmentRetrieval.bind(this),
            this.testDepartmentUpdate.bind(this),
            this.testDepartmentDeletion.bind(this),
            this.testEmailPatternAutoEnrollment.bind(this),
            this.testBulkAutoEnrollment.bind(this),
            this.testDepartmentPatternConfiguration.bind(this),
            this.testDepartmentStatistics.bind(this),
            this.testDepartmentAccessControl.bind(this)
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
    const tester = new DepartmentManagementTester();
    tester.runAllTests().then(() => {
        console.log('\n✅ Department management testing completed');
        process.exit(0);
    }).catch(error => {
        console.error('❌ Department management testing failed:', error);
        process.exit(1);
    });
}

module.exports = DepartmentManagementTester;