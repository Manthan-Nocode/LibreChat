const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

class AdminPanelTester {
  constructor() {
    this.baseUrl = 'http://localhost:3080';
    this.frontendUrl = 'http://localhost:3090';
    this.testResults = [];
    this.totalTests = 0;
    this.passedTests = 0;
    this.failedTests = 0;
  }

  log(message, type = 'info') {
    const timestamp = new Date().toISOString();
    const prefix = type === 'error' ? '❌' : type === 'success' ? '✅' : '🔍';
    console.log(`[${timestamp}] ${prefix} ${message}`);
  }

  async testEndpoint(endpoint, method = 'GET', data = null, headers = {}) {
    try {
      const url = `${this.baseUrl}${endpoint}`;
      const fetch = require('node-fetch');

      const options = {
        method,
        headers: {
          'Content-Type': 'application/json',
          ...headers
        }
      };

      if (data) {
        options.body = JSON.stringify(data);
      }

      const response = await fetch(url, options);
      const result = await response.json();

      return {
        success: response.ok,
        status: response.status,
        data: result,
        response
      };
    } catch (error) {
      return {
        success: false,
        error: error.message,
        status: 500
      };
    }
  }

  async testAuthentication() {
    this.log('Testing authentication endpoints...');

    // Test unauthorized access
    const result = await this.testEndpoint('/api/university/admin/dashboard');
    this.assert(result.status === 401, 'Unauthorized access should return 401');

    // Test with invalid token
    const invalidTokenResult = await this.testEndpoint(
      '/api/university/admin/dashboard',
      'GET',
      null,
      { 'Authorization': 'Bearer invalid-token' }
    );
    this.assert(invalidTokenResult.status === 401, 'Invalid token should return 401');
  }

  async testAdminDashboard() {
    this.log('Testing admin dashboard endpoints...');

    // Test dashboard with valid admin token (we'll need to create a test user first)
    const endpoints = [
      '/api/university/admin/dashboard',
      '/api/university/admin/users',
      '/api/university/admin/budgets',
      '/api/university/admin/departments'
    ];

    for (const endpoint of endpoints) {
      const result = await this.testEndpoint(endpoint);
      this.assert(result.status === 401, `${endpoint} should require authentication`);
    }
  }

  async testComponentImports() {
    this.log('Testing component imports...');

    const components = [
      'client/src/components/university/AdminDashboard.tsx',
      'client/src/components/university/Budgets/BudgetsView.tsx',
      'client/src/components/university/Departments/DepartmentsView.tsx',
      'client/src/components/university/Users/UsersView.tsx',
      'client/src/components/university/Compliance/ComplianceView.tsx',
      'client/src/components/university/Analytics/AnalyticsView.tsx',
      'client/src/components/university/UserManagement.tsx',
      'client/src/components/university/UserDetail.tsx'
    ];

    for (const component of components) {
      const componentPath = path.join(__dirname, component);
      if (fs.existsSync(componentPath)) {
        const content = fs.readFileSync(componentPath, 'utf8');

        // Check for required UI component imports
        const requiredImports = [
          'Card', 'CardHeader', 'CardTitle', 'CardContent',
          'Button', 'Input', 'Badge', 'Table', 'Tabs', 'Select'
        ];

        for (const importName of requiredImports) {
          if (content.includes(`import.*${importName}`)) {
            this.log(`✓ ${component} has ${importName} import`, 'success');
          }
        }
      } else {
        this.log(`❌ Component file not found: ${component}`, 'error');
      }
    }
  }

  async testBackendAPI() {
    this.log('Testing backend API endpoints...');

    // Test university routes
    const universityEndpoints = [
      '/api/university/budget',
      '/api/university/departments',
      '/api/university/users',
      '/api/university/analytics'
    ];

    for (const endpoint of universityEndpoints) {
      const result = await this.testEndpoint(endpoint);
      this.assert(result.status === 401, `${endpoint} should require authentication`);
    }
  }

  async testDatabaseConnection() {
    this.log('Testing database connection...');

    try {
      // Test if we can access the database through the API
      const result = await this.testEndpoint('/api/health');
      if (result.success) {
        this.log('✓ Database connection appears to be working', 'success');
      } else {
        this.log('⚠️ Could not verify database connection', 'info');
      }
    } catch (error) {
      this.log(`❌ Database connection test failed: ${error.message}`, 'error');
    }
  }

  assert(condition, message) {
    this.totalTests++;
    if (condition) {
      this.passedTests++;
      this.log(`✓ ${message}`, 'success');
      this.testResults.push({ test: message, status: 'PASS' });
    } else {
      this.failedTests++;
      this.log(`❌ ${message}`, 'error');
      this.testResults.push({ test: message, status: 'FAIL' });
    }
  }

  async runAllTests() {
    this.log('🚀 Starting Admin Panel Test Suite');
    this.log('=====================================');

    try {
      await this.testAuthentication();
      await this.testAdminDashboard();
      await this.testComponentImports();
      await this.testBackendAPI();
      await this.testDatabaseConnection();

      this.log('=====================================');
      this.log(`📊 Test Results:`);
      this.log(`   Total Tests: ${this.totalTests}`);
      this.log(`   Passed: ${this.passedTests}`);
      this.log(`   Failed: ${this.failedTests}`);
      this.log(`   Success Rate: ${((this.passedTests / this.totalTests) * 100).toFixed(1)}%`);

      if (this.failedTests === 0) {
        this.log('🎉 All tests passed!', 'success');
      } else {
        this.log(`⚠️ ${this.failedTests} tests failed`, 'error');
      }

      // Generate test report
      this.generateReport();
    } catch (error) {
      this.log(`❌ Test suite failed: ${error.message}`, 'error');
    }
  }

  generateReport() {
    const report = {
      timestamp: new Date().toISOString(),
      summary: {
        total: this.totalTests,
        passed: this.passedTests,
        failed: this.failedTests,
        successRate: ((this.passedTests / this.totalTests) * 100).toFixed(1) + '%'
      },
      results: this.testResults,
      recommendations: this.getRecommendations()
    };

    const reportPath = path.join(__dirname, 'admin-panel-test-report.json');
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
    this.log(`📄 Test report generated: ${reportPath}`, 'success');
  }

  getRecommendations() {
    const recommendations = [];

    if (this.failedTests > 0) {
      recommendations.push('Fix failing tests before deployment');
    }

    recommendations.push('Consider adding more comprehensive unit tests');
    recommendations.push('Add integration tests for user workflows');
    recommendations.push('Implement end-to-end testing with Cypress or Playwright');

    return recommendations;
  }
}

// Run the tests
const tester = new AdminPanelTester();
tester.runAllTests().catch(console.error);