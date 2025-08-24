/**
 * Comprehensive University Admin System Test
 * Tests role hierarchy, permissions, and bulk operations
 */

const axios = require('axios');
const { SystemRoles } = require('librechat-data-provider');

const API_BASE = 'http://localhost:3080';

// Test users
const TEST_USERS = {
  superAdmin: {
    email: 'elena.rodriguez@extensionlabs.edu',
    password: 'superadmin123',
    expectedRole: SystemRoles.SUPER_ADMIN
  },
  admin: {
    email: 'sarah.mitchell@extensionlabs.edu', 
    password: 'admin123',
    expectedRole: SystemRoles.ADMIN
  },
  faculty: {
    email: 'emily.rodriguez@extensionlabs.edu',
    password: 'faculty123',
    expectedRole: SystemRoles.FACULTY
  },
  student: {
    email: 'alex.turner@student.extensionlabs.edu',
    password: 'student123',
    expectedRole: SystemRoles.STUDENT
  }
};

class UniversitySystemTester {
  constructor() {
    this.tokens = {};
    this.results = {
      passed: 0,
      failed: 0,
      tests: []
    };
  }

  log(message, type = 'info') {
    const symbols = { info: '📋', success: '✅', error: '❌', warning: '⚠️' };
    console.log(`${symbols[type]} ${message}`);
  }

  async test(description, testFn) {
    try {
      this.log(`Testing: ${description}`);
      await testFn();
      this.results.passed++;
      this.results.tests.push({ description, status: 'PASSED' });
      this.log(`PASSED: ${description}`, 'success');
    } catch (error) {
      this.results.failed++;
      this.results.tests.push({ description, status: 'FAILED', error: error.message });
      this.log(`FAILED: ${description} - ${error.message}`, 'error');
    }
  }

  async login(userType) {
    const user = TEST_USERS[userType];
    const response = await axios.post(`${API_BASE}/api/auth/login`, {
      email: user.email,
      password: user.password
    });

    if (response.data.token) {
      this.tokens[userType] = response.data.token;
      return response.data;
    }
    throw new Error(`Login failed for ${userType}`);
  }

  async makeAuthenticatedRequest(userType, method, endpoint, data = null) {
    const token = this.tokens[userType];
    if (!token) {
      throw new Error(`No token for ${userType}. Login first.`);
    }

    const config = {
      method,
      url: `${API_BASE}${endpoint}`,
      headers: { Authorization: `Bearer ${token}` }
    };

    if (data) {
      config.data = data;
    }

    return axios(config);
  }

  async runAllTests() {
    this.log('🚀 Starting University Admin System Tests', 'info');
    console.log('='.repeat(60));

    // Phase 1: Authentication Tests
    await this.test('Super Admin Login', async () => {
      const result = await this.login('superAdmin');
      if (result.user.role !== SystemRoles.SUPER_ADMIN) {
        throw new Error(`Expected SUPER_ADMIN, got ${result.user.role}`);
      }
    });

    await this.test('Admin Login', async () => {
      const result = await this.login('admin');
      if (result.user.role !== SystemRoles.ADMIN) {
        throw new Error(`Expected ADMIN, got ${result.user.role}`);
      }
    });

    await this.test('Faculty Login', async () => {
      const result = await this.login('faculty');
      if (result.user.role !== SystemRoles.FACULTY) {
        throw new Error(`Expected FACULTY, got ${result.user.role}`);
      }
    });

    await this.test('Student Login', async () => {
      const result = await this.login('student');
      if (result.user.role !== SystemRoles.STUDENT) {
        throw new Error(`Expected STUDENT, got ${result.user.role}`);
      }
    });

    // Phase 2: Role Hierarchy Tests
    await this.test('Super Admin can access admin dashboard', async () => {
      const response = await this.makeAuthenticatedRequest('superAdmin', 'GET', '/api/university/admin/dashboard');
      if (!response.data.success) {
        throw new Error('Super Admin dashboard access failed');
      }
    });

    await this.test('Admin can access admin dashboard', async () => {
      const response = await this.makeAuthenticatedRequest('admin', 'GET', '/api/university/admin/dashboard');
      if (!response.data.success) {
        throw new Error('Admin dashboard access failed');
      }
    });

    await this.test('Faculty cannot access admin dashboard', async () => {
      try {
        await this.makeAuthenticatedRequest('faculty', 'GET', '/api/university/admin/dashboard');
        throw new Error('Faculty should not be able to access admin dashboard');
      } catch (error) {
        if (!error.response || error.response.status !== 403) {
          throw new Error('Expected 403 Forbidden for faculty');
        }
      }
    });

    await this.test('Student cannot access admin dashboard', async () => {
      try {
        await this.makeAuthenticatedRequest('student', 'GET', '/api/university/admin/dashboard');
        throw new Error('Student should not be able to access admin dashboard');
      } catch (error) {
        if (!error.response || error.response.status !== 403) {
          throw new Error('Expected 403 Forbidden for student');
        }
      }
    });

    // Phase 3: Bulk Operations Tests (Super Admin Only)
    await this.test('Super Admin can access bulk analytics', async () => {
      const response = await this.makeAuthenticatedRequest('superAdmin', 'GET', '/api/university/bulk/users/analytics');
      if (!response.data.success || !response.data.data) {
        throw new Error('Bulk analytics failed');
      }
    });

    await this.test('Admin cannot access bulk operations', async () => {
      try {
        await this.makeAuthenticatedRequest('admin', 'GET', '/api/university/bulk/users/analytics');
        throw new Error('Admin should not be able to access bulk operations');
      } catch (error) {
        if (!error.response || error.response.status !== 403) {
          throw new Error('Expected 403 Forbidden for admin bulk operations');
        }
      }
    });

    // Phase 4: User Management Tests
    await this.test('Super Admin can get user list', async () => {
      const response = await this.makeAuthenticatedRequest('superAdmin', 'GET', '/api/university/admin/users');
      if (!response.data.success) {
        throw new Error('User list retrieval failed');
      }
    });

    await this.test('Admin can get user list', async () => {
      const response = await this.makeAuthenticatedRequest('admin', 'GET', '/api/university/admin/users');
      if (!response.data.success) {
        throw new Error('User list retrieval failed for admin');
      }
    });

    // Phase 5: Export Tests
    await this.test('Super Admin can export users as JSON', async () => {
      const response = await this.makeAuthenticatedRequest('superAdmin', 'POST', '/api/university/bulk/export/users', {
        format: 'json',
        fields: ['name', 'email', 'role'],
        filters: { role: SystemRoles.STUDENT }
      });
      if (!response.data.success || !response.data.data) {
        throw new Error('JSON export failed');
      }
    });

    // Phase 6: Role Distribution Verification
    await this.test('Verify role distribution (mostly students)', async () => {
      const response = await this.makeAuthenticatedRequest('superAdmin', 'GET', '/api/university/bulk/users/analytics');
      const roleDistribution = response.data.data.distribution.byRole;
      
      const studentCount = roleDistribution.find(r => r._id === SystemRoles.STUDENT)?.count || 0;
      const totalUsers = response.data.data.summary.totalUsers;
      const studentPercentage = (studentCount / totalUsers) * 100;

      if (studentPercentage < 60) {
        throw new Error(`Students should be majority. Found ${studentPercentage}% students`);
      }

      this.log(`✅ Role distribution verified: ${studentCount}/${totalUsers} users are students (${studentPercentage.toFixed(1)}%)`, 'success');
    });

    // Final Results
    console.log('='.repeat(60));
    this.log('🏁 TEST RESULTS:', 'info');
    console.log(`✅ Passed: ${this.results.passed}`);
    console.log(`❌ Failed: ${this.results.failed}`);
    console.log(`📊 Total: ${this.results.tests.length}`);
    
    if (this.results.failed === 0) {
      this.log('🎉 ALL TESTS PASSED! University Admin System is working correctly.', 'success');
    } else {
      this.log(`⚠️  ${this.results.failed} tests failed. Check the system configuration.`, 'warning');
      console.log('\nFailed Tests:');
      this.results.tests
        .filter(t => t.status === 'FAILED')
        .forEach(t => console.log(`❌ ${t.description}: ${t.error}`));
    }

    return this.results;
  }
}

// Run tests if script is executed directly
if (require.main === module) {
  const tester = new UniversitySystemTester();
  tester.runAllTests().catch(error => {
    console.error('❌ Test runner failed:', error.message);
    process.exit(1);
  });
}

module.exports = UniversitySystemTester;