const mongoose = require('mongoose');
const express = require('express');
const request = require('supertest');

// Import models directly
const UniversityQuota = require('./api/models/university/UniversityQuota');
const UniversityUsage = require('./api/models/university/UniversityUsage');

async function testQuotaEndpoints() {
  try {
    console.log('Connecting to MongoDB...');
    await mongoose.connect('mongodb://localhost:27017/LibreChat');
    console.log('Connected successfully');

    // Test 1: Get user quota directly
    console.log('\n=== Testing User Quota ===');
    const userQuota = await UniversityQuota.findOne({
      level: 'user',
      userId: '68a7b61db07fe80391469c47',
      isActive: true
    });

    if (userQuota) {
      console.log('User Quota found:');
      console.log('- Level:', userQuota.level);
      console.log('- Department:', userQuota.department);
      console.log('- User Role:', userQuota.userRole);
      console.log('- Monthly Quotas:', JSON.stringify(userQuota.monthlyQuotas, null, 2));
      console.log('- Daily Limits:', JSON.stringify(userQuota.dailyLimits, null, 2));
    } else {
      console.log('User quota not found');
    }

    // Test 2: Check university usage
    console.log('\n=== Testing University Usage ===');
    const usageAggregation = await UniversityUsage.aggregate([
      {
        $match: {
          timestamp: {
            $gte: new Date(new Date().getFullYear(), new Date().getMonth(), 1)
          }
        }
      },
      {
        $group: {
          _id: null,
          totalRequests: { $sum: '$requests' },
          totalTokens: { $sum: '$tokens' },
          totalCost: { $sum: '$totalCost' },
          uniqueDepartments: { $addToSet: '$department' },
          uniqueUsers: { $addToSet: '$userId' }
        }
      }
    ]);

    const usage = usageAggregation[0] || {
      totalRequests: 0,
      totalTokens: 0,
      totalCost: 0,
      uniqueDepartments: [],
      uniqueUsers: []
    };

    console.log('University Usage (Monthly):');
    console.log('- Total Requests:', usage.totalRequests);
    console.log('- Total Tokens:', usage.totalTokens);
    console.log('- Total Cost:', usage.totalCost);
    console.log('- Unique Departments:', usage.uniqueDepartments.length);
    console.log('- Unique Users:', usage.uniqueUsers.length);

    // Test 3: Check department quota
    console.log('\n=== Testing Department Quota ===');
    const deptQuota = await UniversityQuota.findOne({
      level: 'department',
      department: 'Computer Science',
      isActive: true
    });

    if (deptQuota) {
      console.log('Department Quota found:');
      console.log('- Level:', deptQuota.level);
      console.log('- Department:', deptQuota.department);
      console.log('- Monthly Quotas:', JSON.stringify(deptQuota.monthlyQuotas, null, 2));
    } else {
      console.log('Department quota not found');
    }

    // Test 4: Check university quota
    console.log('\n=== Testing University Quota ===');
    const uniQuota = await UniversityQuota.findOne({
      level: 'university',
      isActive: true
    });

    if (uniQuota) {
      console.log('University Quota found:');
      console.log('- Level:', uniQuota.level);
      console.log('- Monthly Quotas:', JSON.stringify(uniQuota.monthlyQuotas, null, 2));
      console.log('- Alerts:', JSON.stringify(uniQuota.alerts, null, 2));
    } else {
      console.log('University quota not found');
    }

    // Test 5: Check quota validation method
    console.log('\n=== Testing Quota Validation ===');
    if (userQuota) {
      const canMakeRequest = userQuota.canMakeRequest(1000, 0.01, 'cost-optimized');
      console.log('Can make request (1000 tokens, $0.01):', canMakeRequest);
    }

    await mongoose.disconnect();
    console.log('\nDisconnected from MongoDB');
    console.log('✅ All quota endpoint tests completed');

  } catch (error) {
    console.error('Error:', error.message);
    console.error('Stack:', error.stack);
  }
}

testQuotaEndpoints();