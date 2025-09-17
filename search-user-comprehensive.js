const mongoose = require('mongoose');
const { User } = require('./api/db/models');
const {
  UniversityUsage,
  UniversityQuota,
  UniversityBudget,
  UniversityHelpers
} = require('./api/models/university');

async function searchUserByEmail() {
  try {
    // Connect to MongoDB with correct database name
    await mongoose.connect('mongodb://localhost:27017/LibreChat', {
      useNewUrlParser: true,
      useUnifiedTopology: true
    });

    console.log('✅ Connected to LibreChat database');
    console.log('🔍 Searching for user: mantihantiwari@zohomail.in\n');

    // Search for user by email
    const user = await User.findOne({ email: 'manthantiwari@zohomail.in' });

    if (!user) {
      console.log('❌ User not found with email: manthantiwari@zohomail.in');

      // Search for similar emails
      console.log('\n🔍 Searching for similar email patterns...');
      const similarUsers = await User.find({
        email: { $regex: 'zohomail.in', $options: 'i' }
      }).limit(5);

      if (similarUsers.length > 0) {
        console.log('📧 Found users with similar email domains:');
        similarUsers.forEach(u => {
          console.log(`  - ${u.name} (${u.email}): ${u.role}`);
        });
      } else {
        console.log('❌ No users found with zohomail.in domain');
      }

      return;
    }

    // User found - display basic information
    console.log('👤 User Found:');
    console.log('ID:', user._id.toString());
    console.log('Name:', user.name);
    console.log('Email:', user.email);
    console.log('Role:', user.role);
    console.log('isUniversityAdmin:', user.isUniversityAdmin || false);
    console.log('isSuperAdmin:', user.role === 'SUPER_ADMIN');
    console.log('Provider:', user.provider || 'local');
    console.log('Email Verified:', user.emailVerified || false);
    console.log('Created:', user.createdAt ? new Date(user.createdAt).toLocaleDateString() : 'Unknown');
    console.log('Last Login:', user.lastLogin ? new Date(user.lastLogin).toLocaleDateString() : 'Unknown');

    // Check university-specific data
    console.log('\n🎓 University-Specific Data:');

    // Check university quota
    const quota = await UniversityQuota.findOne({ userId: user._id });
    if (quota) {
      console.log('📊 University Quota:');
      console.log('  Department:', quota.department);
      console.log('  User Role:', quota.userRole);
      console.log('  Monthly Token Limit:', quota.monthlyTokenLimit);
      console.log('  Monthly Cost Limit:', `$${quota.monthlyCostLimit}`);
      console.log('  Current Tokens Used:', quota.currentTokensUsed);
      console.log('  Current Cost Used:', `$${quota.currentCostUsed}`);
      console.log('  Period:', `${quota.currentPeriod.month}/${quota.currentPeriod.year}`);
      console.log('  Premium Requests Used:', quota.premiumRequestsUsed, '/', quota.premiumRequestsLimit);
    } else {
      console.log('❌ No university quota found');
    }

    // Check university usage
    const usage = await UniversityUsage.find({ userId: user._id })
      .sort({ requestTime: -1 })
      .limit(10);

    if (usage.length > 0) {
      console.log(`\n📈 Recent Usage (${usage.length} records):`);
      usage.forEach((record, index) => {
        console.log(`  ${index + 1}. ${record.model} - ${record.tokensUsed.total} tokens - $${record.cost.total.toFixed(4)} - ${record.success ? '✅' : '❌'} ${new Date(record.requestTime).toLocaleDateString()}`);
      });

      // Calculate totals
      const totalTokens = usage.reduce((sum, record) => sum + record.tokensUsed.total, 0);
      const totalCost = usage.reduce((sum, record) => sum + record.cost.total, 0);
      console.log(`  📊 Totals: ${totalTokens} tokens, $${totalCost.toFixed(4)}`);
    } else {
      console.log('\n📈 No usage records found');
    }

    // Check department information
    const department = quota ? quota.department : UniversityHelpers.getDepartmentFromEmail(user.email);
    console.log(`\n🏛️ Department: ${department}`);

    // Check department budget
    const budget = await UniversityBudget.getCurrentBudget(department);
    if (budget) {
      console.log('💰 Department Budget:');
      console.log('  Total Budget:', `$${budget.totalBudget}`);
      console.log('  Spent:', `$${budget.spent}`);
      console.log('  Remaining:', `$${budget.remaining}`);
      console.log('  Period:', new Date(budget.startDate).toLocaleDateString(), 'to', new Date(budget.endDate).toLocaleDateString());
    } else {
      console.log('❌ No department budget found');
    }

    // Authentication status check
    console.log('\n🔐 Authentication Status:');
    console.log('  Account Status:', user.disabled ? 'Disabled' : 'Active');
    console.log('  Password Set:', user.password ? 'Yes' : 'No');
    console.log('  Provider:', user.provider || 'local');

    // Check for any authentication-related issues
    const authIssues = [];
    if (!user.emailVerified) authIssues.push('Email not verified');
    if (user.disabled) authIssues.push('Account disabled');
    if (!user.password && !user.provider) authIssues.push('No authentication method set');

    if (authIssues.length > 0) {
      console.log('  ⚠️  Issues:', authIssues.join(', '));
    } else {
      console.log('  ✅ No authentication issues detected');
    }

    // Permissions summary
    console.log('\n🔑 Permissions Summary:');
    console.log('  Can access university features:', !!(user.isUniversityAdmin || quota));
    console.log('  Admin access:', user.role === 'SUPER_ADMIN' || user.isUniversityAdmin);
    console.log('  Department access:', department || 'None assigned');

  } catch (error) {
    console.error('❌ Error:', error.message);
    console.error('Stack:', error.stack);
  } finally {
    await mongoose.connection.close();
    console.log('\n🔌 Database connection closed');
  }
}

// Execute the search
searchUserByEmail().catch(console.error);