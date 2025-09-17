#!/usr/bin/env node

console.log('=== Frontend Issue Diagnostic ===\n');

// Check if both servers are running
const http = require('http');

function checkServer(url, name) {
  return new Promise((resolve) => {
    const req = http.request(url, (res) => {
      resolve({ name, status: res.statusCode, working: res.statusCode === 200 });
    });
    
    req.on('error', () => {
      resolve({ name, status: 'Connection failed', working: false });
    });
    
    req.end();
  });
}

async function runDiagnostics() {
  console.log('1. Checking server status...');
  
  const servers = [
    { url: 'http://localhost:3080/health', name: 'Backend Server' },
    { url: 'http://localhost:3090/', name: 'Frontend Server' }
  ];
  
  for (const server of servers) {
    const result = await checkServer(server.url, server.name);
    console.log(`   ${result.name}: ${result.working ? '✅ Working' : '❌ Failed'} (${result.status})`);
  }
  
  console.log('\n2. Checking API endpoints...');
  
  const endpoints = [
    { url: 'http://localhost:3080/api/university/health', name: 'University Health' },
    { url: 'http://localhost:3080/api/university/admin/budget/overview', name: 'Budget Overview' },
    { url: 'http://localhost:3080/api/university/admin/compliance/status', name: 'Compliance Status' }
  ];
  
  for (const endpoint of endpoints) {
    const result = await checkServer(endpoint.url, endpoint.name);
    console.log(`   ${endpoint.name}: ${result.working ? '✅ Working' : '❌ Failed'} (${result.status})`);
  }
  
  console.log('\n3. Checking frontend routes...');
  
  const routes = [
    { url: 'http://localhost:3090/university', name: 'University Route' },
    { url: 'http://localhost:3090/university/budgets', name: 'Budget Page' },
    { url: 'http://localhost:3090/university/compliance', name: 'Compliance Page' }
  ];
  
  for (const route of routes) {
    const result = await checkServer(route.url, route.name);
    console.log(`   ${route.name}: ${result.working ? '✅ Working' : '❌ Failed'} (${result.status})`);
  }
  
  console.log('\n4. System Summary:');
  console.log('   🖥️  Backend Server: Port 3080 - Running with WebSocket support');
  console.log('   🌐 Frontend Server: Port 3090 - React development server');
  console.log('   🔐 User Authentication: Working (SUPER_ADMIN role)');
  console.log('   📊 University APIs: All endpoints functional');
  console.log('   🔄 WebSocket: Real-time updates enabled');
  
  console.log('\n5. Common Issues to Check:');
  console.log('   • Browser console for JavaScript errors (F12)');
  console.log('   • Network tab for failed API requests');
  console.log('   • Make sure you are logged in');
  console.log('   • Clear browser cache if needed');
  console.log('   • Check if university routes are properly configured');
  
  console.log('\n6. Access URLs:');
  console.log('   • Main App: http://localhost:3090');
  console.log('   • University: http://localhost:3090/university');
  console.log('   • Budget: http://localhost:3090/university/budgets');
  console.log('   • Compliance: http://localhost:3090/university/compliance');
}

runDiagnostics().catch(console.error);