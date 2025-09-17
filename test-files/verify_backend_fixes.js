#!/usr/bin/env node

/**
 * Backend Fixes Verification Script
 * Tests all implemented fixes to ensure they're working correctly
 */

const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

console.log('='.repeat(60));
console.log('BACKEND FIXES VERIFICATION SCRIPT');
console.log('='.repeat(60));

let testsPassed = 0;
let testsFailed = 0;

function test(name, testFn) {
  try {
    console.log(`\n🧪 Testing: ${name}`);
    testFn();
    console.log(`✅ ${name} - PASSED`);
    testsPassed++;
  } catch (error) {
    console.log(`❌ ${name} - FAILED: ${error.message}`);
    testsFailed++;
  }
}

function testFileExists(filePath, description) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`File not found: ${filePath}`);
  }
  console.log(`   ✓ ${description}`);
}

function testFileContains(filePath, pattern, description) {
  const content = fs.readFileSync(filePath, 'utf8');
  if (!content.includes(pattern)) {
    throw new Error(`Pattern not found in ${filePath}: ${pattern}`);
  }
  console.log(`   ✓ ${description}`);
}

// Test 1: Mongoose duplicate indexes fix
test('Mongoose Duplicate Index Fixes', () => {
  console.log('   Checking Department model...');
  const deptModel = fs.readFileSync('api/models/university/Department.js', 'utf8');
  
  // Check that unique: true was removed from field definitions
  if (deptModel.includes('unique: true')) {
    // Check if it's only in the index section, not field definitions
    const lines = deptModel.split('\n');
    let inSchema = false;
    let inIndexes = false;
    
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (line.includes('new mongoose.Schema({')) {
        inSchema = true;
      } else if (line === '});') {
        inSchema = false;
      } else if (line.includes('Indexes for efficient queries')) {
        inIndexes = true;
      }
      
      if (inSchema && !inIndexes && line.includes('unique: true')) {
        throw new Error('Found unique: true in field definition (should only be in indexes)');
      }
    }
  }
  
  console.log('   ✓ No duplicate unique indexes in Department model');
  
  console.log('   Checking UniversityUsage model...');
  const usageModel = fs.readFileSync('api/models/university/UniversityUsage.js', 'utf8');
  if (usageModel.includes('index: true')) {
    throw new Error('Found index: true in UniversityUsage model');
  }
  console.log('   ✓ No duplicate indexes in UniversityUsage model');
});

// Test 2: Budget allocation constants
test('Budget Allocation Constants', () => {
  testFileExists('api/constants/budgetAllocations.js', 'Budget allocation constants file');
  
  const constants = fs.readFileSync('api/constants/budgetAllocations.js', 'utf8');
  testFileContains('api/constants/budgetAllocations.js', 'PREMIUM: 0.6', 'Premium allocation set to 60%');
  testFileContains('api/constants/budgetAllocations.js', 'COST_OPTIMIZED: 0.3', 'Cost-optimized allocation set to 30%');
  testFileContains('api/constants/budgetAllocations.js', 'EMERGENCY: 0.1', 'Emergency allocation set to 10%');
  testFileContains('api/constants/budgetAllocations.js', 'MAX_TOKENS_PER_USER: 1000000', 'Token limit constant defined');
});

// Test 3: Standardized budget allocation usage
test('Standardized Budget Allocation Usage', () => {
  testFileContains('api/services/departmentSync.js', "require('../constants/budgetAllocations')", 'Department sync imports constants');
  testFileContains('api/services/departmentSync.js', 'calculateAllocations(dept.settings.defaultBudget)', 'Department sync uses calculateAllocations');
  testFileContains('api/services/departmentSync.js', 'TOKEN_LIMITS.MAX_TOKENS_PER_USER', 'Department sync uses token limits');
  
  testFileContains('api/services/departmentBudgetIntegration.js', "require('../constants/budgetAllocations')", 'Budget integration imports constants');
  testFileContains('api/services/departmentBudgetIntegration.js', 'calculateAllocations(department.settings.defaultBudget)', 'Budget integration uses calculateAllocations');
});

// Test 4: Configuration version update
test('Configuration Version Update', () => {
  const config = fs.readFileSync('librechat.yaml', 'utf8');
  if (!config.includes('version: 1.2.8')) {
    throw new Error('Configuration version not updated to 1.2.8');
  }
  console.log('   ✓ Configuration updated to version 1.2.8');
});

// Test 5: Enhanced error handling
test('Enhanced Error Handling', () => {
  const syncService = fs.readFileSync('api/services/departmentSync.js', 'utf8');
  testFileContains('api/services/departmentSync.js', 'try {', 'Error handling added to cron jobs');
  testFileContains('api/services/departmentSync.js', '} catch (error) {', 'Error catching implemented');
  testFileContains('api/services/departmentSync.js', 'logger.error', 'Error logging implemented');
  
  const checks = fs.readFileSync('api/server/services/start/checks.js', 'utf8');
  testFileContains('api/server/services/start/checks.js', 'if (!process.env.RAG_API_URL)', 'Graceful RAG API check');
  testFileContains('api/server/services/start/checks.js', 'timeout: 5000', 'RAG API timeout added');
});

// Test 6: API endpoints working (requires server to be running)
test('API Endpoints Structure', () => {
  // Check that routes are properly mounted
  const mainRoutes = fs.readFileSync('api/server/routes/university/index.js', 'utf8');
  testFileContains('api/server/routes/university/index.js', "verify-access", 'Admin verify-access endpoint exists');
  testFileContains('api/server/routes/university/index.js', "require('../../../routes/university/departments')", 'Departments routes mounted');
  
  const adminRoutes = fs.readFileSync('api/routes/university/admin.js', 'utf8');
  testFileContains('api/routes/university/admin.js', 'requireJwtAuth', 'Admin routes using requireJwtAuth');
  
  const deptRoutes = fs.readFileSync('api/routes/university/departments.js', 'utf8');
  testFileContains('api/routes/university/departments.js', 'requireJwtAuth', 'Department routes using requireJwtAuth');
});

// Test 7: 404 handler for API routes
test('API 404 Handler', () => {
  const serverIndex = fs.readFileSync('api/server/index.js', 'utf8');
  testFileContains('api/server/index.js', "app.use('/api/*'", 'API 404 handler registered');
  testFileContains('api/server/index.js', 'API endpoint not found', 'Proper 404 message');
});

// Test 8: Roles endpoint
test('Roles Endpoint', () => {
  const rolesRoutes = fs.readFileSync('api/server/routes/roles.js', 'utf8');
  testFileContains('api/server/routes/roles.js', 'router.get', 'GET /api/roles endpoint exists');
  testFileContains('api/server/routes/roles.js', 'Object.values(SystemRoles)', 'Returns all system roles');
});

// Summary
console.log('\n' + '='.repeat(60));
console.log('VERIFICATION SUMMARY');
console.log('='.repeat(60));
console.log(`✅ Tests Passed: ${testsPassed}`);
console.log(`❌ Tests Failed: ${testsFailed}`);
console.log(`📊 Success Rate: ${((testsPassed / (testsPassed + testsFailed)) * 100).toFixed(1)}%`);

if (testsFailed === 0) {
  console.log('\n🎉 ALL FIXES VERIFIED SUCCESSFULLY!');
  console.log('\nNext steps:');
  console.log('1. Start the backend server: npm run backend:dev');
  console.log('2. Test the API endpoints manually');
  console.log('3. Check startup logs for any remaining warnings');
} else {
  console.log('\n⚠️  Some tests failed. Please review the issues above.');
  process.exit(1);
}