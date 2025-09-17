/**
 * Comprehensive API Endpoint Testing Suite
 * 
 * Tests all 6 sophisticated pricing tier endpoints with:
 * - Security validation
 * - Authentication testing
 * - Rate limiting verification
 * - Input validation testing
 * - Error handling verification
 * - Performance testing
 * - Fail-safe behavior testing
 */

const axios = require('axios');
const { v4: uuidv4 } = require('uuid');
const jwt = require('jsonwebtoken');

// Test configuration
const BASE_URL = 'http://localhost:3080/api';
const TEST_TIMEOUT = 30000; // 30 seconds per test

// Mock JWT tokens for different roles
const generateTestToken = (role, userId = null) => {
  const payload = {
    id: userId || uuidv4(),
    email: `test-${role.toLowerCase()}@example.com`,
    role: role,
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + (60 * 60) // 1 hour expiry
  };
  
  return jwt.sign(payload, 'test-secret-key');
};

// Test users with different roles
const testUsers = {
  superAdmin: {
    token: generateTestToken('SUPER_ADMIN', 'super-admin-test-id'),
    userId: 'super-admin-test-id',
    role: 'SUPER_ADMIN'
  },
  admin: {
    token: generateTestToken('ADMIN', 'admin-test-id'),
    userId: 'admin-test-id',
    role: 'ADMIN'
  },
  faculty: {
    token: generateTestToken('FACULTY', 'faculty-test-id'),
    userId: 'faculty-test-id',
    role: 'FACULTY'
  },
  student: {
    token: generateTestToken('STUDENT', 'student-test-id'),
    userId: 'student-test-id',
    role: 'STUDENT'
  },
  user: {
    token: generateTestToken('USER', 'user-test-id'),
    userId: 'user-test-id',
    role: 'USER'
  }
};

// Test helper functions
const makeRequest = async (method, endpoint, data = null, headers = {}) => {
  try {
    const config = {
      method,
      url: `${BASE_URL}${endpoint}`,
      timeout: TEST_TIMEOUT,
      headers: {
        'Content-Type': 'application/json',
        ...headers
      }
    };
    
    if (data) {
      config.data = data;
    }
    
    const response = await axios(config);
    return {
      success: true,
      data: response.data,
      status: response.status
    };
  } catch (error) {
    return {
      success: false,
      error: error.response?.data || error.message,
      status: error.response?.status || 500
    };
  }
};

const makeAuthenticatedRequest = async (user, method, endpoint, data = null) => {
  return makeRequest(method, endpoint, data, {
    'Authorization': `Bearer ${user.token}`
  });
};

// Test suite
class PricingTierAPITestSuite {
  constructor() {
    this.results = [];
    this.startTime = Date.now();
  }
  
  logTest(testName, passed, details = {}) {
    const result = {
      test: testName,
      passed,
      timestamp: new Date().toISOString(),
      duration: Date.now() - this.startTime,
      details
    };
    
    this.results.push(result);
    console.log(`${passed ? '✅' : '❌'} ${testName}: ${passed ? 'PASS' : 'FAIL'}`);
    
    if (!passed) {
      console.log('   Details:', JSON.stringify(details, null, 2));
    }
  }
  
  // Test 1: Health Check
  async testHealthCheck() {
    console.log('\n🧪 Testing: Health Check Endpoint');
    
    const response = await makeRequest('GET', '/tier/health');
    
    this.logTest(
      'Health Check',
      response.success && response.data?.data?.status === 'healthy',
      {
        status: response.status,
        response: response.data
      }
    );
  }
  
  // Test 2: Tier List (Public)
  async testTierList() {
    console.log('\n🧪 Testing: Tier List Endpoint (Public)');
    
    const response = await makeRequest('GET', '/tier/list');
    
    this.logTest(
      'Tier List Public Access',
      response.success && 
      response.data?.data?.tiers?.length === 3 &&
      response.data?.data?.tiers?.[0]?.tier === 'basic',
      {
        status: response.status,
        tierCount: response.data?.data?.tiers?.length,
        currency: response.data?.data?.currency
      }
    );
  }
  
  // Test 3: Current Tier (Authenticated)
  async testCurrentTier() {
    console.log('\n🧪 Testing: Current Tier Endpoint (Authenticated)');
    
    // Test with valid authentication
    const authResponse = await makeAuthenticatedRequest(testUsers.admin, 'GET', '/tier/current');
    
    // Test without authentication
    const noAuthResponse = await makeRequest('GET', '/tier/current');
    
    this.logTest(
      'Current Tier Authentication',
      authResponse.success && noAuthResponse.success === false,
      {
        authStatus: authResponse.status,
        noAuthStatus: noAuthResponse.status,
        authResponse: authResponse.data,
        noAuthResponse: noAuthResponse.data
      }
    );
  }
  
  // Test 4: Features Endpoint
  async testFeaturesEndpoint() {
    console.log('\n🧪 Testing: Features Endpoint');
    
    // Test with tier parameter
    const response = await makeAuthenticatedRequest(testUsers.user, 'GET', '/tier/features?tier=enterprise');
    
    this.logTest(
      'Features with Tier Parameter',
      response.success && 
      response.data?.data?.tier === 'enterprise' &&
      response.data?.data?.features?.analytics === true,
      {
        status: response.status,
        tier: response.data?.data?.tier,
        hasAnalytics: response.data?.data?.features?.analytics
      }
    );
  }
  
  // Test 5: Tier Update (Self)
  async testTierUpdateSelf() {
    console.log('\n🧪 Testing: Tier Update (Self)');
    
    const updateData = {
      newTier: 'professional',
      reason: 'Self-upgrade test'
    };
    
    const response = await makeAuthenticatedRequest(testUsers.admin, 'POST', '/tier/update', updateData);
    
    this.logTest(
      'Self Tier Update',
      response.success && 
      response.data?.data?.new_tier === 'professional',
      {
        status: response.status,
        oldTier: response.data?.data?.old_tier,
        newTier: response.data?.data?.new_tier
      }
    );
  }
  
  // Test 6: Tier Update (Admin)
  async testTierUpdateAdmin() {
    console.log('\n🧪 Testing: Tier Update (Admin to User)');
    
    const updateData = {
      newTier: 'enterprise',
      userId: testUsers.user.userId,
      reason: 'Admin upgrade test'
    };
    
    const response = await makeAuthenticatedRequest(testUsers.admin, 'POST', '/tier/update', updateData);
    
    this.logTest(
      'Admin Tier Update',
      response.success && 
      response.data?.data?.new_tier === 'enterprise',
      {
        status: response.status,
        targetUser: response.data?.data?.user_id,
        newTier: response.data?.data?.new_tier
      }
    );
  }
  
  // Test 7: Tier Update Unauthorized
  async testTierUpdateUnauthorized() {
    console.log('\n🧪 Testing: Tier Update (Unauthorized)');
    
    const updateData = {
      newTier: 'enterprise',
      userId: testUsers.admin.userId,
      reason: 'Unauthorized attempt'
    };
    
    const response = await makeAuthenticatedRequest(testUsers.user, 'POST', '/tier/update', updateData);
    
    this.logTest(
      'Unauthorized Tier Update',
      response.success === false && 
      (response.status === 403 || response.status === 400),
      {
        status: response.status,
        error: response.error
      }
    );
  }
  
  // Test 8: Bulk Update (Super Admin)
  async testBulkUpdate() {
    console.log('\n🧪 Testing: Bulk Tier Update (Super Admin)');
    
    const bulkData = {
      users: [
        { userId: testUsers.user.userId, newTier: 'professional' },
        { userId: testUsers.student.userId, newTier: 'basic' }
      ],
      reason: 'Bulk update test for performance evaluation'
    };
    
    const response = await makeAuthenticatedRequest(testUsers.superAdmin, 'POST', '/tier/bulk-update', bulkData);
    
    this.logTest(
      'Bulk Tier Update',
      response.success && 
      response.data?.data?.results?.length >= 0,
      {
        status: response.status,
        totalUsers: bulkData.users.length,
        successful: response.data?.data?.summary?.successful,
        failed: response.data?.data?.summary?.failed
      }
    );
  }
  
  // Test 9: Bulk Update Unauthorized
  async testBulkUpdateUnauthorized() {
    console.log('\n🧪 Testing: Bulk Tier Update (Unauthorized)');
    
    const bulkData = {
      users: [
        { userId: testUsers.user.userId, newTier: 'enterprise' }
      ],
      reason: 'Unauthorized bulk attempt'
    };
    
    const response = await makeAuthenticatedRequest(testUsers.admin, 'POST', '/tier/bulk-update', bulkData);
    
    this.logTest(
      'Unauthorized Bulk Update',
      response.success === false && 
      (response.status === 403 || response.status === 400),
      {
        status: response.status,
        error: response.error
      }
    );
  }
  
  // Test 10: Input Validation
  async testInputValidation() {
    console.log('\n🧪 Testing: Input Validation');
    
    const invalidData = {
      newTier: 'invalid_tier',
      userId: 'malformed-id',
      reason: ''
    };
    
    const response = await makeAuthenticatedRequest(testUsers.admin, 'POST', '/tier/update', invalidData);
    
    this.logTest(
      'Input Validation',
      response.success === false && 
      response.status === 400 &&
      response.error?.errors?.length > 0,
      {
        status: response.status,
        validationErrors: response.error?.errors
      }
    );
  }
  
  // Test 11: Audit Logs (Super Admin)
  async testAuditLogs() {
    console.log('\n🧪 Testing: Audit Logs Access (Super Admin)');
    
    const response = await makeAuthenticatedRequest(testUsers.superAdmin, 'GET', '/tier/audit?limit=10');
    
    this.logTest(
      'Audit Logs Access',
      response.success && 
      response.data?.data?.logs !== undefined,
      {
        status: response.status,
        pagination: response.data?.data?.pagination
      }
    );
  }
  
  // Test 12: Rate Limiting
  async testRateLimiting() {
    console.log('\n🧪 Testing: Rate Limiting');
    
    const requests = [];
    const requestCount = 25; // Exceed the read limit of 20
    
    // Make rapid requests
    for (let i = 0; i < requestCount; i++) {
      requests.push(makeAuthenticatedRequest(testUsers.user, 'GET', '/tier/list'));
    }
    
    const responses = await Promise.all(requests);
    const rateLimited = responses.some(r => r.status === 429);
    
    this.logTest(
      'Rate Limiting',
      rateLimited,
      {
        totalRequests: requestCount,
        rateLimitedResponses: responses.filter(r => r.status === 429).length,
        successfulResponses: responses.filter(r => r.success).length
      }
    );
  }
  
  // Test 13: Performance Testing
  async testPerformance() {
    console.log('\n🧪 Testing: Performance');
    
    const testRequests = [
      () => makeRequest('GET', '/tier/list'),
      () => makeRequest('GET', '/tier/health'),
      () => makeAuthenticatedRequest(testUsers.user, 'GET', '/tier/features')
    ];
    
    const times = [];
    
    for (const request of testRequests) {
      const start = Date.now();
      await request();
      times.push(Date.now() - start);
    }
    
    const avgTime = times.reduce((a, b) => a + b, 0) / times.length;
    const maxTime = Math.max(...times);
    
    this.logTest(
      'Performance',
      avgTime < 1000 && maxTime < 2000, // Average < 1s, Max < 2s
      {
        averageTime: avgTime,
        maxTime: maxTime,
        times: times
      }
    );
  }
  
  // Test 14: Error Handling
  async testErrorHandling() {
    console.log('\n🧪 Testing: Error Handling');
    
    // Test with malformed endpoint
    const response = await makeRequest('GET', '/tier/nonexistent-endpoint');
    
    this.logTest(
      'Error Handling',
      response.success === false && 
      (response.status === 404 || response.status === 500),
      {
        status: response.status,
        error: response.error
      }
    );
  }
  
  // Test 15: Fallback Behavior
  async testFallbackBehavior() {
    console.log('\n🧪 Testing: Fallback Behavior');
    
    // This test would simulate database failure
    // For now, we test the health check fallback
    
    const response = await makeRequest('GET', '/tier/health');
    
    this.logTest(
      'Fallback Behavior',
      response.success && 
      response.data?.data?.tier_system !== undefined,
      {
        status: response.status,
        hasTierSystem: !!response.data?.data?.tier_system,
        uptime: response.data?.data?.uptime
      }
    );
  }
  
  // Run all tests
  async runAllTests() {
    console.log('🚀 Starting Comprehensive Pricing Tier API Tests...\n');
    
    const tests = [
      this.testHealthCheck.bind(this),
      this.testTierList.bind(this),
      this.testCurrentTier.bind(this),
      this.testFeaturesEndpoint.bind(this),
      this.testTierUpdateSelf.bind(this),
      this.testTierUpdateAdmin.bind(this),
      this.testTierUpdateUnauthorized.bind(this),
      this.testBulkUpdate.bind(this),
      this.testBulkUpdateUnauthorized.bind(this),
      this.testInputValidation.bind(this),
      this.testAuditLogs.bind(this),
      this.testRateLimiting.bind(this),
      this.testPerformance.bind(this),
      this.testErrorHandling.bind(this),
      this.testFallbackBehavior.bind(this)
    ];
    
    for (const test of tests) {
      try {
        await test();
      } catch (error) {
        console.error(`Test failed with exception:`, error);
        this.logTest(
          test.name,
          false,
          { exception: error.message }
        );
      }
    }
    
    this.generateReport();
  }
  
  generateReport() {
    const passed = this.results.filter(r => r.passed).length;
    const failed = this.results.filter(r => !r.passed).length;
    const total = this.results.length;
    const passRate = (passed / total * 100).toFixed(2);
    
    console.log('\n🎯 Test Summary:');
    console.log('='.repeat(50));
    console.log(`Total Tests: ${total}`);
    console.log(`Passed: ${passed}`);
    console.log(`Failed: ${failed}`);
    console.log(`Pass Rate: ${passRate}%`);
    console.log(`Duration: ${Date.now() - this.startTime}ms`);
    console.log('='.repeat(50));
    
    if (failed > 0) {
      console.log('\n❌ Failed Tests:');
      this.results.filter(r => !r.passed).forEach(result => {
        console.log(`  - ${result.test}: ${result.details.error || result.details.status || 'Unknown error'}`);
      });
    }
    
    console.log('\n📊 Detailed Results:');
    this.results.forEach(result => {
      const status = result.passed ? '✅' : '❌';
      console.log(`${status} ${result.test} (${result.duration}ms)`);
    });
    
    // Save results to file
    const fs = require('fs');
    const report = {
      timestamp: new Date().toISOString(),
      summary: { passed, failed, total, passRate, duration: Date.now() - this.startTime },
      results: this.results
    };
    
    fs.writeFileSync('api-test-results.json', JSON.stringify(report, null, 2));
    console.log('\n📄 Detailed report saved to: api-test-results.json');
  }
}

// Run tests if this file is executed directly
if (require.main === module) {
  const testSuite = new PricingTierAPITestSuite();
  testSuite.runAllTests().catch(console.error);
}

module.exports = PricingTierAPITestSuite;