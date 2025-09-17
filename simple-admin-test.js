const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');

class SimpleAdminTester {
  constructor() {
    this.baseUrl = 'http://localhost:3080';
    this.results = [];
  }

  log(message, type = 'info') {
    const timestamp = new Date().toISOString();
    const prefix = type === 'error' ? '❌' : type === 'success' ? '✅' : '🔍';
    console.log(`[${timestamp}] ${prefix} ${message}`);
  }

  request(url, method = 'GET', headers = {}) {
    return new Promise((resolve, reject) => {
      const parsedUrl = new URL(url);
      const isHttps = parsedUrl.protocol === 'https:';
      const client = isHttps ? https : http;

      const options = {
        hostname: parsedUrl.hostname,
        port: parsedUrl.port || (isHttps ? 443 : 80),
        path: parsedUrl.pathname + parsedUrl.search,
        method: method,
        headers: {
          'Content-Type': 'application/json',
          ...headers
        }
      };

      const req = client.request(options, (res) => {
        let data = '';
        res.on('data', (chunk) => {
          data += chunk;
        });
        res.on('end', () => {
          resolve({
            status: res.statusCode,
            headers: res.headers,
            data: data
          });
        });
      });

      req.on('error', (error) => {
        reject(error);
      });

      req.end();
    });
  }

  async testEndpoint(endpoint, expectedStatus = 401) {
    try {
      const url = `${this.baseUrl}${endpoint}`;
      const response = await this.request(url);

      this.log(`Testing ${endpoint}: Status ${response.status} (expected ${expectedStatus})`);

      if (response.status === expectedStatus) {
        this.log(`✓ ${endpoint} returned expected status ${expectedStatus}`, 'success');
        return true;
      } else {
        this.log(`❌ ${endpoint} returned ${response.status}, expected ${expectedStatus}`, 'error');
        return false;
      }
    } catch (error) {
      this.log(`❌ ${endpoint} failed: ${error.message}`, 'error');
      return false;
    }
  }

  async testAuthentication() {
    this.log('Testing authentication endpoints...');

    const tests = [
      { endpoint: '/api/university/admin/dashboard', expected: 401 },
      { endpoint: '/api/university/admin/users', expected: 401 },
      { endpoint: '/api/university/budget', expected: 401 },
      { endpoint: '/api/university/departments', expected: 401 },
      { endpoint: '/api/university/users', expected: 401 }
    ];

    let passed = 0;
    for (const test of tests) {
      const result = await this.testEndpoint(test.endpoint, test.expected);
      if (result) passed++;
    }

    this.log(`Authentication tests: ${passed}/${tests.length} passed`);
    return passed === tests.length;
  }

  async testComponentFiles() {
    this.log('Testing component files...');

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

    let found = 0;
    for (const component of components) {
      const componentPath = path.join(__dirname, component);
      if (fs.existsSync(componentPath)) {
        this.log(`✓ Found component: ${component}`, 'success');
        found++;

        // Check for UI component imports
        const content = fs.readFileSync(componentPath, 'utf8');
        const requiredImports = ['Card', 'Button', 'Input', 'Badge'];

        for (const importName of requiredImports) {
          if (content.includes(`import.*${importName}`) || content.includes(`from '~/components/ui/${importName.toLowerCase()}'`)) {
            this.log(`  ✓ ${component} has ${importName} import`, 'success');
          }
        }
      } else {
        this.log(`❌ Missing component: ${component}`, 'error');
      }
    }

    this.log(`Component files: ${found}/${components.length} found`);
    return found === components.length;
  }

  async testServerHealth() {
    this.log('Testing server health...');

    try {
      const response = await this.request(`${this.baseUrl}/api/health`);
      this.log(`Health check status: ${response.status}`);
      return response.status === 200;
    } catch (error) {
      this.log(`Health check failed: ${error.message}`, 'error');
      return false;
    }
  }

  async runTests() {
    this.log('🚀 Starting Simple Admin Panel Test');
    this.log('=================================');

    const results = {
      authentication: await this.testAuthentication(),
      components: await this.testComponentFiles(),
      health: await this.testServerHealth()
    };

    this.log('=================================');
    this.log('📊 Test Results:');
    this.log(`   Authentication: ${results.authentication ? 'PASS' : 'FAIL'}`);
    this.log(`   Components: ${results.components ? 'PASS' : 'FAIL'}`);
    this.log(`   Health Check: ${results.health ? 'PASS' : 'FAIL'}`);

    const totalTests = Object.keys(results).length;
    const passedTests = Object.values(results).filter(Boolean).length;
    const successRate = ((passedTests / totalTests) * 100).toFixed(1);

    this.log(`   Overall: ${passedTests}/${totalTests} (${successRate}%)`);

    if (passedTests === totalTests) {
      this.log('🎉 All tests passed!', 'success');
    } else {
      this.log(`⚠️ ${totalTests - passedTests} test categories failed`, 'error');
    }
  }
}

// Run the tests
const tester = new SimpleAdminTester();
tester.runTests().catch(console.error);