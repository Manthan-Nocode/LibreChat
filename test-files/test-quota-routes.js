const express = require('express');
const mongoose = require('mongoose');
const request = require('supertest');

// Import the quota routes directly
const quotaRouter = require('./api/routes/university/quota');

async function testQuotaRoutes() {
  try {
    console.log('Connecting to MongoDB...');
    await mongoose.connect('mongodb://localhost:27017/LibreChat');
    console.log('Connected successfully');

    // Create a test Express app
    const app = express();
    app.use(express.json());

    // Mock authentication middleware
    const mockAuth = (req, res, next) => {
      req.user = {
        id: '68a7b61db07fe80391469c47',
        email: 'manthantiwari@zohomail.in',
        role: 'SUPER_ADMIN'
      };
      next();
    };

    // Apply mock auth to quota routes
    app.use('/quota', mockAuth, quotaRouter);

    // Test 1: University-wide quota endpoint
    console.log('\n=== Testing University Quota Endpoint ===');
    const uniResponse = await request(app)
      .get('/quota/university')
      .set('Authorization', 'Bearer mock-token');

    console.log('University Quota Response:', uniResponse.status);
    console.log('Response body:', JSON.stringify(uniResponse.body, null, 2));

    // Test 2: User quota endpoint
    console.log('\n=== Testing User Quota Endpoint ===');
    const userResponse = await request(app)
      .get('/quota/user')
      .set('Authorization', 'Bearer mock-token');

    console.log('User Quota Response:', userResponse.status);
    console.log('Response body:', JSON.stringify(userResponse.body, null, 2));

    // Test 3: Specific user quota endpoint
    console.log('\n=== Testing Specific User Quota Endpoint ===');
    const specificUserResponse = await request(app)
      .get('/quota/user/68a7b61db07fe80391469c47')
      .set('Authorization', 'Bearer mock-token');

    console.log('Specific User Quota Response:', specificUserResponse.status);
    console.log('Response body:', JSON.stringify(specificUserResponse.body, null, 2));

    // Test 4: Department quota endpoint
    console.log('\n=== Testing Department Quota Endpoint ===');
    const deptResponse = await request(app)
      .get('/quota/department/Computer Science')
      .set('Authorization', 'Bearer mock-token');

    console.log('Department Quota Response:', deptResponse.status);
    console.log('Response body:', JSON.stringify(deptResponse.body, null, 2));

    // Test 5: Departments quota endpoint
    console.log('\n=== Testing Departments Quota Endpoint ===');
    const deptsResponse = await request(app)
      .get('/quota/departments')
      .set('Authorization', 'Bearer mock-token');

    console.log('Departments Quota Response:', deptsResponse.status);
    console.log('Response body:', JSON.stringify(deptsResponse.body, null, 2));

    // Test 6: Quota check endpoint
    console.log('\n=== Testing Quota Check Endpoint ===');
    const checkResponse = await request(app)
      .post('/quota/check')
      .send({
        tokensNeeded: 1000,
        cost: 0.01,
        modelTier: 'cost-optimized'
      })
      .set('Authorization', 'Bearer mock-token');

    console.log('Quota Check Response:', checkResponse.status);
    console.log('Response body:', JSON.stringify(checkResponse.body, null, 2));

    await mongoose.disconnect();
    console.log('\nDisconnected from MongoDB');
    console.log('✅ All quota route tests completed');

  } catch (error) {
    console.error('Error:', error.message);
    console.error('Stack:', error.stack);
  }
}

testQuotaRoutes();