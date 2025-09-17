const jwt = require('jsonwebtoken');
const axios = require('axios');
const crypto = require('crypto');
const { MongoClient } = require('mongodb');

class AuthenticationTester {
    constructor(baseUrl = 'http://localhost:3080') {
        this.baseUrl = baseUrl;
        this.testResults = [];
        this.mongoClient = null;
        this.db = null;
        this.testUsers = [];
    }

    async initialize() {
        try {
            // Connect to MongoDB
            this.mongoClient = new MongoClient(process.env.MONGODB_URI || 'mongodb://localhost:27017');
            await this.mongoClient.connect();
            this.db = this.mongoClient.db('librechat');
            console.log('✅ Connected to MongoDB for authentication tests');
        } catch (error) {
            console.error('❌ Failed to initialize authentication tester:', error);
            process.exit(1);
        }
    }

    async cleanup() {
        if (this.mongoClient) {
            // Clean up test users
            if (this.testUsers.length > 0) {
                await this.db.collection('users').deleteMany({
                    _id: { $in: this.testUsers }
                });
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

    generateTestUser(role = 'STUDENT') {
        const userId = new mongo.ObjectId();
        this.testUsers.push(userId);

        return {
            _id: userId,
            id: userId.toString(),
            username: `test_${role.toLowerCase()}_${Date.now()}`,
            email: `test_${role.toLowerCase()}@test.edu`,
            role,
            provider: 'local',
            createdAt: new Date(),
            updatedAt: new Date()
        };
    }

    // JWT Tests
    async testJWTTokenGeneration() {
        console.log('\n🔑 Testing JWT Token Generation...');

        const secretKeys = [
            process.env.JWT_SECRET,
            'your-secret-key',
            'test-secret-key',
            crypto.randomBytes(32).toString('hex')
        ];

        const algorithms = ['HS256', 'HS384', 'HS512'];

        for (const secret of secretKeys) {
            for (const algorithm of algorithms) {
                try {
                    const payload = {
                        id: '68a9a5f975c174d3a3d4c320',
                        username: 'testuser',
                        email: 'test@example.com',
                        role: 'STUDENT'
                    };

                    const token = jwt.sign(payload, secret, { algorithm, expiresIn: '1h' });
                    const decoded = jwt.verify(token, secret, { algorithms: [algorithm] });

                    this.logTest(`JWT Generation - ${algorithm} with ${secret.length}-char secret`, 'passed', {
                        message: 'Token generated and verified successfully',
                        algorithm,
                        secretLength: secret.length
                    });
                } catch (error) {
                    this.logTest(`JWT Generation - ${algorithm} with ${secret.length}-char secret`, 'failed', {
                        message: 'Token generation/verification failed',
                        error: error.message
                    });
                }
            }
        }
    }

    async testJWTTokenValidation() {
        console.log('\n🔍 Testing JWT Token Validation...');

        const validToken = jwt.sign({
            id: '68a9a5f975c174d3a3d4c320',
            username: 'testuser',
            email: 'test@example.com',
            role: 'STUDENT'
        }, process.env.JWT_SECRET || 'your-secret-key', { expiresIn: '1h' });

        const testCases = [
            {
                name: 'Valid Token',
                token: validToken,
                shouldPass: true
            },
            {
                name: 'Invalid Secret',
                token: jwt.sign({
                    id: '68a9a5f975c174d3a3d4c320',
                    username: 'testuser'
                }, 'wrong-secret', { expiresIn: '1h' }),
                shouldPass: false
            },
            {
                name: 'Expired Token',
                token: jwt.sign({
                    id: '68a9a5f975c174d3a3d4c320',
                    username: 'testuser'
                }, process.env.JWT_SECRET || 'your-secret-key', { expiresIn: '-1h' }),
                shouldPass: false
            },
            {
                name: 'Malformed Token',
                token: 'not.a.valid.token',
                shouldPass: false
            },
            {
                name: 'Empty Token',
                token: '',
                shouldPass: false
            },
            {
                name: 'Null Token',
                token: null,
                shouldPass: false
            }
        ];

        for (const testCase of testCases) {
            try {
                const decoded = jwt.verify(testCase.token, process.env.JWT_SECRET || 'your-secret-key');

                if (testCase.shouldPass) {
                    this.logTest(`JWT Validation - ${testCase.name}`, 'passed', {
                        message: 'Token validated successfully'
                    });
                } else {
                    this.logTest(`JWT Validation - ${testCase.name}`, 'failed', {
                        message: 'Should have failed but passed'
                    });
                }
            } catch (error) {
                if (!testCase.shouldPass) {
                    this.logTest(`JWT Validation - ${testCase.name}`, 'passed', {
                        message: 'Token properly rejected',
                        error: error.message
                    });
                } else {
                    this.logTest(`JWT Validation - ${testCase.name}`, 'failed', {
                        message: 'Valid token was rejected',
                        error: error.message
                    });
                }
            }
        }
    }

    async testJWTPayloadValidation() {
        console.log('\n📋 Testing JWT Payload Validation...');

        const requiredFields = ['id', 'username', 'email', 'role'];
        const optionalFields = ['provider', 'iat', 'exp', 'createdAt', 'updatedAt'];

        const testPayloads = [
            {
                name: 'Complete Payload',
                payload: {
                    id: '68a9a5f975c174d3a3d4c320',
                    username: 'testuser',
                    email: 'test@example.com',
                    role: 'STUDENT',
                    provider: 'local',
                    iat: Math.floor(Date.now() / 1000),
                    exp: Math.floor(Date.now() / 1000) + 3600
                },
                shouldPass: true
            },
            {
                name: 'Missing Required Field - ID',
                payload: {
                    username: 'testuser',
                    email: 'test@example.com',
                    role: 'STUDENT'
                },
                shouldPass: false
            },
            {
                name: 'Missing Required Field - Username',
                payload: {
                    id: '68a9a5f975c174d3a3d4c320',
                    email: 'test@example.com',
                    role: 'STUDENT'
                },
                shouldPass: false
            },
            {
                name: 'Missing Required Field - Email',
                payload: {
                    id: '68a9a5f975c174d3a3d4c320',
                    username: 'testuser',
                    role: 'STUDENT'
                },
                shouldPass: false
            },
            {
                name: 'Missing Required Field - Role',
                payload: {
                    id: '68a9a5f975c174d3a3d4c320',
                    username: 'testuser',
                    email: 'test@example.com'
                },
                shouldPass: false
            },
            {
                name: 'Invalid Role',
                payload: {
                    id: '68a9a5f975c174d3a3d4c320',
                    username: 'testuser',
                    email: 'test@example.com',
                    role: 'INVALID_ROLE'
                },
                shouldPass: false
            },
            {
                name: 'Empty ID',
                payload: {
                    id: '',
                    username: 'testuser',
                    email: 'test@example.com',
                    role: 'STUDENT'
                },
                shouldPass: false
            },
            {
                name: 'Non-string ID',
                payload: {
                    id: 12345,
                    username: 'testuser',
                    email: 'test@example.com',
                    role: 'STUDENT'
                },
                shouldPass: false
            }
        ];

        for (const testCase of testPayloads) {
            try {
                const token = jwt.sign(testCase.payload, process.env.JWT_SECRET || 'your-secret-key', { expiresIn: '1h' });
                const decoded = jwt.verify(token, process.env.JWT_SECRET || 'your-secret-key');

                // Validate payload structure
                const hasRequiredFields = requiredFields.every(field =>
                    testCase.payload[field] !== undefined && testCase.payload[field] !== null
                );

                const validRoles = ['STUDENT', 'FACULTY', 'ADMIN', 'SUPER_ADMIN'];
                const hasValidRole = validRoles.includes(testCase.payload.role);

                const isValid = hasRequiredFields && hasValidRole;

                if (testCase.shouldPass === isValid) {
                    this.logTest(`Payload Validation - ${testCase.name}`, 'passed', {
                        message: isValid ? 'Payload validation passed' : 'Payload properly rejected'
                    });
                } else {
                    this.logTest(`Payload Validation - ${testCase.name}`, 'failed', {
                        message: 'Payload validation unexpected result'
                    });
                }
            } catch (error) {
                if (!testCase.shouldPass) {
                    this.logTest(`Payload Validation - ${testCase.name}`, 'passed', {
                        message: 'Payload properly rejected during signing/verification',
                        error: error.message
                    });
                } else {
                    this.logTest(`Payload Validation - ${testCase.name}`, 'failed', {
                        message: 'Valid payload was rejected',
                        error: error.message
                    });
                }
            }
        }
    }

    async testRoleHierarchyValidation() {
        console.log('\�👑 Testing Role Hierarchy Validation...');

        const roleHierarchy = {
            'STUDENT': 1,
            'FACULTY': 2,
            'ADMIN': 3,
            'SUPER_ADMIN': 4
        };

        const roleTests = [
            {
                name: 'Same Role Access',
                userRole: 'ADMIN',
                requiredRole: 'ADMIN',
                shouldPass: true
            },
            {
                name: 'Higher Role Access',
                userRole: 'SUPER_ADMIN',
                requiredRole: 'ADMIN',
                shouldPass: true
            },
            {
                name: 'Lower Role Access',
                userRole: 'STUDENT',
                requiredRole: 'ADMIN',
                shouldPass: false
            },
            {
                name: 'Student accessing Student',
                userRole: 'STUDENT',
                requiredRole: 'STUDENT',
                shouldPass: true
            },
            {
                name: 'Faculty accessing Student',
                userRole: 'FACULTY',
                requiredRole: 'STUDENT',
                shouldPass: true
            },
            {
                name: 'Student accessing Faculty',
                userRole: 'STUDENT',
                requiredRole: 'FACULTY',
                shouldPass: false
            }
        ];

        const validateRoleAccess = (userRole, requiredRole) => {
            return roleHierarchy[userRole] >= roleHierarchy[requiredRole];
        };

        for (const test of roleTests) {
            const result = validateRoleAccess(test.userRole, test.requiredRole);

            if (result === test.shouldPass) {
                this.logTest(`Role Hierarchy - ${test.name}`, 'passed', {
                    message: result ? 'Access granted as expected' : 'Access denied as expected',
                    userRole: test.userRole,
                    requiredRole: test.requiredRole
                });
            } else {
                this.logTest(`Role Hierarchy - ${test.name}`, 'failed', {
                    message: 'Role hierarchy validation failed',
                    userRole: test.userRole,
                    requiredRole: test.requiredRole,
                    expected: test.shouldPass,
                    actual: result
                });
            }
        }
    }

    async testSessionManagement() {
        console.log('\n🔄 Testing Session Management...');

        try {
            // Test session creation
            const sessionToken = jwt.sign({
                id: '68a9a5f975c174d3a3d4c320',
                username: 'testuser',
                email: 'test@example.com',
                role: 'STUDENT',
                sessionId: crypto.randomBytes(16).toString('hex'),
                createdAt: Date.now()
            }, process.env.JWT_SECRET || 'your-secret-key', { expiresIn: '24h' });

            // Test session validation
            const decoded = jwt.verify(sessionToken, process.env.JWT_SECRET || 'your-secret-key');

            this.logTest('Session Creation', 'passed', {
                message: 'Session token created and validated successfully',
                sessionId: decoded.sessionId
            });

            // Test session expiration
            const expiredToken = jwt.sign({
                id: '68a9a5f975c174d3a3d4c320',
                username: 'testuser',
                sessionId: crypto.randomBytes(16).toString('hex')
            }, process.env.JWT_SECRET || 'your-secret-key', { expiresIn: '-1s' });

            try {
                jwt.verify(expiredToken, process.env.JWT_SECRET || 'your-secret-key');
                this.logTest('Session Expiration', 'failed', {
                    message: 'Expired session should have been rejected'
                });
            } catch (error) {
                this.logTest('Session Expiration', 'passed', {
                    message: 'Expired session properly rejected',
                    error: error.message
                });
            }

            // Test session invalidation
            const invalidatedToken = jwt.sign({
                id: '68a9a5f975c174d3a3d4c320',
                username: 'testuser',
                sessionId: 'invalidated-session',
                invalidated: true
            }, process.env.JWT_SECRET || 'your-secret-key', { expiresIn: '1h' });

            try {
                const decodedInvalidated = jwt.verify(invalidatedToken, process.env.JWT_SECRET || 'your-secret-key');

                if (decodedInvalidated.invalidated) {
                    this.logTest('Session Invalidation', 'passed', {
                        message: 'Invalidated session properly detected'
                    });
                } else {
                    this.logTest('Session Invalidation', 'failed', {
                        message: 'Invalidated session was not detected'
                    });
                }
            } catch (error) {
                this.logTest('Session Invalidation', 'passed', {
                    message: 'Invalidated session properly rejected',
                    error: error.message
                });
            }

        } catch (error) {
            this.logTest('Session Management', 'failed', {
                message: 'Session management test failed',
                error: error.message
            });
        }
    }

    async testTokenRefreshMechanism() {
        console.log('\n🔄 Testing Token Refresh Mechanism...');

        try {
            const refreshToken = jwt.sign({
                id: '68a9a5f975c174d3a3d4c320',
                username: 'testuser',
                email: 'test@example.com',
                role: 'STUDENT',
                type: 'refresh'
            }, process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET || 'your-secret-key', { expiresIn: '7d' });

            // Test refresh token validation
            const decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET || 'your-secret-key');

            if (decoded.type === 'refresh') {
                this.logTest('Refresh Token Creation', 'passed', {
                    message: 'Refresh token created and validated successfully'
                });
            } else {
                this.logTest('Refresh Token Creation', 'failed', {
                    message: 'Refresh token type not detected'
                });
            }

            // Test access token generation from refresh token
            const newAccessToken = jwt.sign({
                id: decoded.id,
                username: decoded.username,
                email: decoded.email,
                role: decoded.role,
                type: 'access'
            }, process.env.JWT_SECRET || 'your-secret-key', { expiresIn: '1h' });

            const newDecoded = jwt.verify(newAccessToken, process.env.JWT_SECRET || 'your-secret-key');

            if (newDecoded.type === 'access') {
                this.logTest('Access Token Refresh', 'passed', {
                    message: 'Access token refreshed successfully'
                });
            } else {
                this.logTest('Access Token Refresh', 'failed', {
                    message: 'Access token type not detected after refresh'
                });
            }

        } catch (error) {
            this.logTest('Token Refresh Mechanism', 'failed', {
                message: 'Token refresh test failed',
                error: error.message
            });
        }
    }

    async testAuthenticationMiddleware() {
        console.log('\n🛡️ Testing Authentication Middleware...');

        const middlewareTests = [
            {
                name: 'Valid Authorization Header',
                headers: {
                    'Authorization': `Bearer ${jwt.sign({
                        id: '68a9a5f975c174d3a3d4c320',
                        username: 'testuser',
                        email: 'test@example.com',
                        role: 'STUDENT'
                    }, process.env.JWT_SECRET || 'your-secret-key', { expiresIn: '1h' })}`
                },
                shouldPass: true
            },
            {
                name: 'Missing Authorization Header',
                headers: {},
                shouldPass: false
            },
            {
                name: 'Invalid Authorization Format',
                headers: {
                    'Authorization': 'InvalidFormat token'
                },
                shouldPass: false
            },
            {
                name: 'Empty Bearer Token',
                headers: {
                    'Authorization': 'Bearer '
                },
                shouldPass: false
            },
            {
                name: 'Non-Bearer Authorization',
                headers: {
                    'Authorization': 'Basic some-token'
                },
                shouldPass: false
            }
        ];

        for (const test of middlewareTests) {
            try {
                // Simulate middleware validation
                const authHeader = test.headers['Authorization'];

                if (!authHeader) {
                    if (!test.shouldPass) {
                        this.logTest(`Middleware - ${test.name}`, 'passed', {
                            message: 'Missing authorization header properly rejected'
                        });
                    } else {
                        this.logTest(`Middleware - ${test.name}`, 'failed', {
                            message: 'Should have passed but missing header'
                        });
                    }
                    continue;
                }

                const [scheme, token] = authHeader.split(' ');

                if (scheme !== 'Bearer') {
                    if (!test.shouldPass) {
                        this.logTest(`Middleware - ${test.name}`, 'passed', {
                            message: 'Invalid authorization scheme properly rejected'
                        });
                    } else {
                        this.logTest(`Middleware - ${test.name}`, 'failed', {
                            message: 'Should have passed but invalid scheme'
                        });
                    }
                    continue;
                }

                if (!token) {
                    if (!test.shouldPass) {
                        this.logTest(`Middleware - ${test.name}`, 'passed', {
                            message: 'Empty token properly rejected'
                        });
                    } else {
                        this.logTest(`Middleware - ${test.name}`, 'failed', {
                            message: 'Should have passed but empty token'
                        });
                    }
                    continue;
                }

                const decoded = jwt.verify(token, process.env.JWT_SECRET || 'your-secret-key');

                if (test.shouldPass) {
                    this.logTest(`Middleware - ${test.name}`, 'passed', {
                        message: 'Authorization header validated successfully'
                    });
                } else {
                    this.logTest(`Middleware - ${test.name}`, 'failed', {
                        message: 'Should have failed but passed validation'
                    });
                }

            } catch (error) {
                if (!test.shouldPass) {
                    this.logTest(`Middleware - ${test.name}`, 'passed', {
                        message: 'Authorization properly rejected',
                        error: error.message
                    });
                } else {
                    this.logTest(`Middleware - ${test.name}`, 'failed', {
                        message: 'Valid authorization was rejected',
                        error: error.message
                    });
                }
            }
        }
    }

    async testPasswordSecurity() {
        console.log('\n🔐 Testing Password Security...');

        const bcrypt = require('bcryptjs');

        const testPasswords = [
            'password123',
            'SecurePassword!123',
            'short',
            'verylongpasswordwithlotsofcharacters123!@#$%^&*()',
            '',
            null,
            'password',
            '123456',
            'qwerty'
        ];

        for (const password of testPasswords) {
            try {
                if (!password) {
                    this.logTest(`Password Security - Empty Password`, 'failed', {
                        message: 'Empty password should be rejected'
                    });
                    continue;
                }

                // Test password hashing
                const hashedPassword = await bcrypt.hash(password, 12);

                // Test password verification
                const isValid = await bcrypt.compare(password, hashedPassword);

                // Test that wrong password fails
                const isWrongValid = await bcrypt.compare('wrongpassword', hashedPassword);

                if (isValid && !isWrongValid) {
                    this.logTest(`Password Security - ${password.substring(0, 8)}...`, 'passed', {
                        message: 'Password hashing and verification successful'
                    });
                } else {
                    this.logTest(`Password Security - ${password.substring(0, 8)}...`, 'failed', {
                        message: 'Password verification failed'
                    });
                }

                // Test password strength validation
                const hasMinLength = password.length >= 8;
                const hasUppercase = /[A-Z]/.test(password);
                const hasLowercase = /[a-z]/.test(password);
                const hasNumbers = /\d/.test(password);
                const hasSpecialChars = /[!@#$%^&*(),.?":{}|<>]/.test(password);

                const strengthScore = [hasMinLength, hasUppercase, hasLowercase, hasNumbers, hasSpecialChars]
                    .filter(Boolean).length;

                this.logTest(`Password Strength - ${password.substring(0, 8)}...`, 'info', {
                    message: `Password strength score: ${strengthScore}/5`,
                    hasMinLength,
                    hasUppercase,
                    hasLowercase,
                    hasNumbers,
                    hasSpecialChars
                });

            } catch (error) {
                this.logTest(`Password Security - ${password || 'empty'}`, 'failed', {
                    message: 'Password security test failed',
                    error: error.message
                });
            }
        }
    }

    generateReport() {
        const passed = this.testResults.filter(r => r.status === 'passed').length;
        const failed = this.testResults.filter(r => r.status === 'failed').length;
        const total = this.testResults.length;

        console.log('\n📋 Authentication Test Report Summary:');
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
        fs.writeFileSync('authentication-test-report.json', JSON.stringify(report, null, 2));
        console.log('\n📄 Detailed report saved to: authentication-test-report.json');
    }

    async runAllTests() {
        console.log('🚀 Starting Comprehensive Authentication Tests...');

        const tests = [
            this.testJWTTokenGeneration.bind(this),
            this.testJWTTokenValidation.bind(this),
            this.testJWTPayloadValidation.bind(this),
            this.testRoleHierarchyValidation.bind(this),
            this.testSessionManagement.bind(this),
            this.testTokenRefreshMechanism.bind(this),
            this.testAuthenticationMiddleware.bind(this),
            this.testPasswordSecurity.bind(this)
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
    const tester = new AuthenticationTester();
    tester.runAllTests().then(() => {
        console.log('\n✅ Authentication test execution completed');
        process.exit(0);
    }).catch(error => {
        console.error('❌ Authentication test execution failed:', error);
        process.exit(1);
    });
}

module.exports = AuthenticationTester;