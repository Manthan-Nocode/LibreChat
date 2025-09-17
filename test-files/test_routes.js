#!/usr/bin/env node

/**
 * Simple route test to check all registered university admin routes
 */

const fetch = require('node-fetch');

const BASE_URL = 'http://localhost:3080';
const API_URL = `${BASE_URL}/api/university`;

// Get fresh token for testing
async function getAuthToken() {
  try {
    const response = await fetch(`${BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        email: 'manthantiwari@zohomail.in',
        password: 'admin123'
      })
    });
    
    if (!response.ok) {
      throw new Error(`Login failed: ${response.status}`);
    }
    
    const data = await response.json();
    return data.token;
  } catch (error) {
    console.error('Failed to get auth token:', error.message);
    return null;
  }
}

// Will be set after login
let headers = {
  'Content-Type': 'application/json'
};

async function testRoute(route) {
  try {
    console.log(`\n🧪 Testing: ${route}`);
    console.log(`   GET ${API_URL}${route}`);
    
    const response = await fetch(`${API_URL}${route}`, {
      method: 'GET',
      headers
    });
    
    console.log(`   Status: ${response.status}`);
    
    if (response.ok) {
      const data = await response.json();
      console.log(`✅ ${route} - SUCCESS`);
      return true;
    } else {
      const text = await response.text();
      console.log(`❌ ${route} - FAILED (${response.status})`);
      if (response.status === 404) {
        console.log(`   Response: ${text.substring(0, 100)}...`);
      }
      return false;
    }
  } catch (error) {
    console.log(`❌ ${route} - ERROR: ${error.message}`);
    return false;
  }
}

async function runTests() {
  console.log('='.repeat(60));
  console.log('UNIVERSITY ADMIN ROUTE TEST');
  console.log('='.repeat(60));
  
  // First, login to get token
  console.log('\n🔑 Logging in to get authentication token...');
  const token = await getAuthToken();
  if (!token) {
    console.log('❌ Failed to get authentication token. Exiting.');
    return;
  }
  
  headers['Authorization'] = `Bearer ${token}`;
  console.log('✅ Authentication token obtained');
  
  let passed = 0;
  let failed = 0;
  
  // Test all known routes
  const routes = [
    '/admin/test-public',
    '/admin/test-simple',
    '/admin/status-check',
    '/admin/verify-access',
    '/admin/dashboard',
    '/admin/budget/overview',
    '/admin/budget/departments',
    '/admin/budget/alerts',
    '/admin/compliance/status',
    '/admin/users'
  ];
  
  for (const route of routes) {
    const success = await testRoute(route);
    if (success) passed++; else failed++;
  }
  
  // Summary
  console.log('\n' + '='.repeat(60));
  console.log('ROUTE TEST SUMMARY');
  console.log('='.repeat(60));
  console.log(`✅ Passed: ${passed}`);
  console.log(`❌ Failed: ${failed}`);
  console.log(`📊 Success Rate: ${((passed / (passed + failed)) * 100).toFixed(1)}%`);
  
  if (failed === 0) {
    console.log('\n🎉 ALL ROUTES WORKING!');
  } else {
    console.log('\n⚠️  Some routes failed. The routes may not be properly registered.');
  }
}

runTests().catch(console.error);