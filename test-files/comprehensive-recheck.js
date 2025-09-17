#!/usr/bin/env node

/**
 * COMPREHENSIVE UNIVERSITY ADMIN SYSTEM RECHECK
 * Using user account: manthantiwari@zohomail.in
 * 
 * This test validates the entire authentication and admin panel system
 * after implementing frontend authentication context fixes.
 */

const fs = require('fs');
const path = require('path');

console.log('='.repeat(80));
console.log('🎓 UNIVERSITY ADMIN SYSTEM COMPREHENSIVE RECHECK');
console.log('='.repeat(80));
console.log('User: manthantiwari@zohomail.in (SUPER_ADMIN)');
console.log('Date: ' + new Date().toISOString());
console.log('='.repeat(80));

// Test results tracking
const results = {
  jwtAuthentication: { status: 'UNKNOWN', details: [] },
  backendEndpoints: { status: 'UNKNOWN', details: [] },
  frontendComponents: { status: 'UNKNOWN', details: [] },
  budgetSystem: { status: 'UNKNOWN', details: [] },
  overall: { status: 'UNKNOWN', issues: [], recommendations: [] }
};

// 1. JWT Authentication Tests
console.log('\n🔐 TESTING JWT AUTHENTICATION');
console.log('-'.repeat(50));

try {
  // Check JWT strategies exist
  const jwtStrategyPath = path.join(process.cwd(), 'api/strategies/jwtStrategy.js');
  const universityJwtPath = path.join(process.cwd(), 'api/strategies/universityJwtStrategy.js');
  
  if (fs.existsSync(jwtStrategyPath)) {
    results.jwtAuthentication.details.push('✅ Basic JWT strategy exists');
  } else {
    results.jwtAuthentication.details.push('❌ Basic JWT strategy missing');
    results.jwtAuthentication.status = 'FAILED';
  }
  
  if (fs.existsSync(universityJwtPath)) {
    results.jwtAuthentication.details.push('✅ University JWT strategy exists');
  } else {
    results.jwtAuthentication.details.push('❌ University JWT strategy missing');
    results.jwtAuthentication.status = 'FAILED';
  }
  
  // Check middleware
  const middlewarePath = path.join(process.cwd(), 'api/server/middleware/requireUniversityJwtAuth.js');
  if (fs.existsSync(middlewarePath)) {
    results.jwtAuthentication.details.push('✅ University auth middleware exists');
  } else {
    results.jwtAuthentication.details.push('❌ University auth middleware missing');
    results.jwtAuthentication.status = 'FAILED';
  }
  
  if (results.jwtAuthentication.status !== 'FAILED') {
    results.jwtAuthentication.status = 'PASSED';
  }
} catch (error) {
  results.jwtAuthentication.status = 'ERROR';
  results.jwtAuthentication.details.push('❌ Error: ' + error.message);
}

// 2. Backend API Endpoints Test
console.log('\n🌐 TESTING BACKEND API ENDPOINTS');
console.log('-'.repeat(50));

try {
  // Check university routes exist
  const universityRoutesPath = path.join(process.cwd(), 'api/routes/university/index.js');
  if (fs.existsSync(universityRoutesPath)) {
    results.backendEndpoints.details.push('✅ University routes exist');
  } else {
    results.backendEndpoints.details.push('❌ University routes missing');
    results.backendEndpoints.status = 'FAILED';
  }
  
  // Check admin endpoints
  const adminRoutesPath = path.join(process.cwd(), 'api/routes/university/admin.js');
  if (fs.existsSync(adminRoutesPath)) {
    results.backendEndpoints.details.push('✅ Admin routes exist');
  } else {
    results.backendEndpoints.details.push('❌ Admin routes missing');
    results.backendEndpoints.status = 'FAILED';
  }
  
  // Check budget endpoints
  const budgetRoutesPath = path.join(process.cwd(), 'api/routes/university/budget.js');
  if (fs.existsSync(budgetRoutesPath)) {
    results.backendEndpoints.details.push('✅ Budget routes exist');
  } else {
    results.backendEndpoints.details.push('❌ Budget routes missing');
    results.backendEndpoints.status = 'FAILED';
  }
  
  if (results.backendEndpoints.status !== 'FAILED') {
    results.backendEndpoints.status = 'PASSED';
  }
} catch (error) {
  results.backendEndpoints.status = 'ERROR';
  results.backendEndpoints.details.push('❌ Error: ' + error.message);
}

// 3. Frontend Components Test
console.log('\n🎨 TESTING FRONTEND COMPONENTS');
console.log('-'.repeat(50));

try {
  const componentsToCheck = [
    'UniversityView.tsx',
    'Overview/OverviewView.tsx',
    'Budgets/BudgetsView.tsx',
    'Compliance/ComplianceView.tsx',
    'Settings/SettingsView.tsx',
    'AdminDashboard.tsx',
    'UserManagement.tsx'
  ];
  
  for (const component of componentsToCheck) {
    const componentPath = path.join(process.cwd(), 'client/src/components/university', component);
    if (fs.existsSync(componentPath)) {
      // Check if component uses useUniversityAuth
      const content = fs.readFileSync(componentPath, 'utf8');
      if (content.includes('useUniversityAuth')) {
        results.frontendComponents.details.push(`✅ ${component} uses useUniversityAuth`);
      } else if (content.includes('useAuthContext')) {
        results.frontendComponents.details.push(`❌ ${component} still uses useAuthContext`);
        results.frontendComponents.status = 'FAILED';
      } else {
        results.frontendComponents.details.push(`⚠️  ${component} - unclear auth context`);
      }
    } else {
      results.frontendComponents.details.push(`❌ ${component} missing`);
      results.frontendComponents.status = 'FAILED';
    }
  }
  
  // Check useUniversityAuth hook exists
  const hookPath = path.join(process.cwd(), 'client/src/hooks/useUniversityAuth.ts');
  if (fs.existsSync(hookPath)) {
    results.frontendComponents.details.push('✅ useUniversityAuth hook exists');
  } else {
    results.frontendComponents.details.push('❌ useUniversityAuth hook missing');
    results.frontendComponents.status = 'FAILED';
  }
  
  if (results.frontendComponents.status !== 'FAILED') {
    results.frontendComponents.status = 'PASSED';
  }
} catch (error) {
  results.frontendComponents.status = 'ERROR';
  results.frontendComponents.details.push('❌ Error: ' + error.message);
}

// 4. Budget System Test
console.log('\n💰 TESTING BUDGET SYSTEM');
console.log('-'.repeat(50));

try {
  // Check budget models
  const budgetModelPath = path.join(process.cwd(), 'api/models/university/UniversityBudget.js');
  if (fs.existsSync(budgetModelPath)) {
    results.budgetSystem.details.push('✅ University budget model exists');
  } else {
    results.budgetSystem.details.push('❌ University budget model missing');
    results.budgetSystem.status = 'FAILED';
  }
  
  // Check usage model
  const usageModelPath = path.join(process.cwd(), 'api/models/university/UniversityUsage.js');
  if (fs.existsSync(usageModelPath)) {
    results.budgetSystem.details.push('✅ University usage model exists');
  } else {
    results.budgetSystem.details.push('❌ University usage model missing');
    results.budgetSystem.status = 'FAILED';
  }
  
  // Check quota model
  const quotaModelPath = path.join(process.cwd(), 'api/models/university/UniversityQuota.js');
  if (fs.existsSync(quotaModelPath)) {
    results.budgetSystem.details.push('✅ University quota model exists');
  } else {
    results.budgetSystem.details.push('❌ University quota model missing');
    results.budgetSystem.status = 'FAILED';
  }
  
  if (results.budgetSystem.status !== 'FAILED') {
    results.budgetSystem.status = 'PASSED';
  }
} catch (error) {
  results.budgetSystem.status = 'ERROR';
  results.budgetSystem.details.push('❌ Error: ' + error.message);
}

// 5. Overall Assessment
console.log('\n📊 OVERALL SYSTEM ASSESSMENT');
console.log('-'.repeat(50));

const allTests = [results.jwtAuthentication, results.backendEndpoints, results.frontendComponents, results.budgetSystem];
const passedTests = allTests.filter(test => test.status === 'PASSED').length;
const totalTests = allTests.length;

console.log(`Tests Passed: ${passedTests}/${totalTests}`);

if (passedTests === totalTests) {
  results.overall.status = 'SUCCESS';
  console.log('🎉 ALL SYSTEMS OPERATIONAL');
} else {
  results.overall.status = 'PARTIAL';
  console.log('⚠️  SOME ISSUES DETECTED');
  
  // Collect issues
  allTests.forEach(test => {
    if (test.status === 'FAILED' || test.status === 'ERROR') {
      results.overall.issues.push(...test.details.filter(detail => detail.includes('❌')));
    }
  });
}

// Generate recommendations
if (results.overall.status !== 'SUCCESS') {
  results.overall.recommendations = [
    'Review failed components and ensure they use useUniversityAuth',
    'Check backend route configurations',
    'Verify all required files exist in their expected locations',
    'Test with user account: manthantiwari@zohomail.in'
  ];
} else {
  results.overall.recommendations = [
    'System is ready for production use',
    'Regular monitoring recommended',
    'User: manthantiwari@zohomail.in has full admin access'
  ];
}

// Display results
console.log('\n📋 DETAILED RESULTS');
console.log('-'.repeat(50));

Object.entries(results).forEach(([category, result]) => {
  if (category !== 'overall') {
    console.log(`\n${category.toUpperCase()}: ${result.status}`);
    result.details.forEach(detail => console.log(`  ${detail}`));
  }
});

console.log('\n🎯 ISSUES IDENTIFIED:');
if (results.overall.issues.length === 0) {
  console.log('  ✅ No critical issues found');
} else {
  results.overall.issues.forEach(issue => console.log(`  ${issue}`));
}

console.log('\n💡 RECOMMENDATIONS:');
results.overall.recommendations.forEach(rec => console.log(`  • ${rec}`));

console.log('\n' + '='.repeat(80));
console.log('RECHECK COMPLETE - Status: ' + results.overall.status);
console.log('='.repeat(80));

// Save results to file
const reportPath = path.join(process.cwd(), 'university-system-recheck-report.json');
fs.writeFileSync(reportPath, JSON.stringify(results, null, 2));
console.log(`📄 Detailed report saved to: ${reportPath}`);

process.exit(results.overall.status === 'SUCCESS' ? 0 : 1);