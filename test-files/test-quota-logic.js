const mongoose = require('mongoose');
const { UniversityQuota } = require('./api/models/university');
const { UniversityUsage } = require('./api/models/university');

async function testQuotaLogic() {
  try {
    console.log('Connecting to MongoDB...');
    await mongoose.connect('mongodb://localhost:27017/LibreChat');
    console.log('Connected successfully');

    // Test 1: Get university quota
    console.log('\n=== Testing University Quota Logic ===');
    const universityQuota = await UniversityQuota.findOne({
      level: 'university',
      isActive: true
    });

    if (universityQuota) {
      console.log('✅ University quota found');
      console.log('Level:', universityQuota.level);
      console.log('Monthly quotas:', JSON.stringify(universityQuota.monthlyQuotas, null, 2));
      console.log('Daily limits:', JSON.stringify(universityQuota.dailyLimits, null, 2));
    } else {
      console.log('❌ University quota not found');
    }

    // Test 2: Get user quota
    console.log('\n=== Testing User Quota Logic ===');
    const userQuota = await UniversityQuota.findOne({
      level: 'user',
      userId: '68a7b61db07fe80391469c47',
      isActive: true
    });

    if (userQuota) {
      console.log('✅ User quota found');
      console.log('Level:', userQuota.level);
      console.log('Department:', userQuota.department);
      console.log('User role:', userQuota.userRole);
      console.log('Monthly quotas:', JSON.stringify(userQuota.monthlyQuotas, null, 2));
      console.log('Daily limits:', JSON.stringify(userQuota.dailyLimits, null, 2));

      // Test quota validation
      console.log('\n=== Testing Quota Validation ===');
      if (userQuota.canMakeRequest) {
        const test1 = userQuota.canMakeRequest(1000, 0.01, 'cost-optimized');
        console.log('Can make request (1000 tokens, $0.01):', test1);

        const test2 = userQuota.canMakeRequest(100000, 100, 'premium');
        console.log('Can make request (100000 tokens, $100):', test2);
      } else {
        console.log('❌ canMakeRequest method not found');
      }
    } else {
      console.log('❌ User quota not found');
    }

    // Test 3: Get university usage aggregation
    console.log('\n=== Testing University Usage Aggregation ===');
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

    console.log('University usage (monthly):');
    console.log('- Total requests:', usage.totalRequests);
    console.log('- Total tokens:', usage.totalTokens);
    console.log('- Total cost:', usage.totalCost);
    console.log('- Unique departments:', usage.uniqueDepartments.length);
    console.log('- Unique users:', usage.uniqueUsers.length);

    // Test 4: Get department breakdown
    console.log('\n=== Testing Department Breakdown ===');
    const departmentBreakdown = await UniversityUsage.aggregate([
      {
        $match: {
          timestamp: {
            $gte: new Date(new Date().getFullYear(), new Date().getMonth(), 1)
          }
        }
      },
      {
        $group: {
          _id: '$department',
          requests: { $sum: '$requests' },
          tokens: { $sum: '$tokens' },
          cost: { $sum: '$totalCost' },
          users: { $addToSet: '$userId' }
        }
      },
      {
        $project: {
          department: '$_id',
          requests: 1,
          tokens: 1,
          cost: 1,
          userCount: { $size: '$users' },
          _id: 0
        }
      }
    ]);

    console.log('Department breakdown:');
    departmentBreakdown.forEach(dept => {
      console.log(`- ${dept.department}: ${dept.requests} requests, ${dept.tokens} tokens, $${dept.cost}, ${dept.userCount} users`);
    });

    // Test 5: Calculate utilization rates
    console.log('\n=== Testing Utilization Calculations ===');
    if (universityQuota) {
      const premiumUtilization = universityQuota.monthlyQuotas.premium.allocated > 0
        ? (usage.totalCost / universityQuota.monthlyQuotas.premium.allocated) * 100
        : 0;

      const tokenUtilization = universityQuota.monthlyQuotas.tokens.allocated > 0
        ? (usage.totalTokens / universityQuota.monthlyQuotas.tokens.allocated) * 100
        : 0;

      console.log('Premium utilization:', premiumUtilization.toFixed(2) + '%');
      console.log('Token utilization:', tokenUtilization.toFixed(2) + '%');
    }

    await mongoose.disconnect();
    console.log('\nDisconnected from MongoDB');
    console.log('✅ All quota logic tests completed successfully');

  } catch (error) {
    console.error('Error:', error.message);
    console.error('Stack:', error.stack);
  }
}

testQuotaLogic();