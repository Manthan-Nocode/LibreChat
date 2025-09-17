const mongoose = require('mongoose');
const UniversityBudget = require('./models/university/UniversityBudget');

async function createRealBudgetData() {
  try {
    // Connect to MongoDB
    await mongoose.connect('mongodb://127.0.0.1:27017/LibreChat');
    console.log('Connected to MongoDB');

    // Load User model schema
    const userSchema = new mongoose.Schema({
      email: { type: String, required: true, unique: true },
      password: { type: String, required: true },
      name: { type: String },
      role: { type: String, default: 'USER' },
      provider: { type: String, default: 'local' }
    });

    const User = mongoose.model('User', userSchema);
    const adminUser = await User.findOne({ email: 'manthantiwari@zohomail.in' });
    
    if (!adminUser) {
      console.log('Admin user not found. Creating one...');
      // Create admin user if not exists
      const bcrypt = require('bcryptjs');
      const hashedPassword = await bcrypt.hash('password', 10);
      adminUser = new User({
        email: 'manthantiwari@zohomail.in',
        password: hashedPassword,
        name: 'Manthan Tiwari',
        role: 'SUPER_ADMIN',
        provider: 'local'
      });
      await adminUser.save();
    }

    console.log('Admin user found/created:', adminUser.email);

    // Define departments with their budget allocations
    const departments = [
      { name: 'Computer Science', totalBudget: 50000 },
      { name: 'Engineering', totalBudget: 45000 },
      { name: 'Business', totalBudget: 35000 },
      { name: 'Mathematics', totalBudget: 25000 },
      { name: 'Physics', totalBudget: 20000 },
      { name: 'Chemistry', totalBudget: 18000 },
      { name: 'Biology', totalBudget: 22000 },
      { name: 'Economics', totalBudget: 28000 }
    ];

    // Current date and period
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth() + 1;

    // Clear existing budgets for this period
    await UniversityBudget.deleteMany({
      'period.year': currentYear,
      'period.month': currentMonth
    });

    console.log('Cleared existing budgets for current period');

    // Create budgets for each department with 60/30/10 allocation
    const budgetPromises = departments.map(dept => {
      const premiumBudget = Math.round(dept.totalBudget * 0.6); // 60%
      const costOptimizedBudget = Math.round(dept.totalBudget * 0.3); // 30%
      const emergencyBudget = Math.round(dept.totalBudget * 0.1); // 10%

      // Calculate some realistic spending (30-70% of budget)
      const spendingPercentage = 0.3 + Math.random() * 0.4; // 30-70%
      const totalSpent = Math.round(dept.totalBudget * spendingPercentage);
      const premiumSpent = Math.round(premiumBudget * spendingPercentage);
      const costOptimizedSpent = Math.round(costOptimizedBudget * spendingPercentage);

      const startDate = new Date(currentYear, currentMonth - 1, 1);
      const endDate = new Date(currentYear, currentMonth, 0);

      const budget = new UniversityBudget({
        department: dept.name,
        budgetPeriod: 'monthly',
        period: {
          start: startDate,
          end: endDate,
          month: currentMonth,
          year: currentYear
        },
        allocations: {
          total: dept.totalBudget,
          premium: premiumBudget,
          costOptimized: costOptimizedBudget,
          emergency: emergencyBudget
        },
        spent: {
          total: totalSpent,
          premium: premiumSpent,
          costOptimized: costOptimizedSpent
        },
        limits: {
          userCount: Math.floor(50 + Math.random() * 200), // 50-250 users
          requestsPerUser: 100,
          tokensPerUser: 50000
        },
        alerts: {
          enabled: true,
          thresholds: {
            warning: 75,
            critical: 90,
            emergency: 95
          },
          recipients: [
            { email: 'manthantiwari@zohomail.in', role: 'admin' }
          ]
        },
        status: 'active',
        autoRenew: true,
        approval: {
          status: 'approved',
          approvedBy: adminUser._id,
          approvedAt: new Date(),
          notes: 'Monthly budget allocation approved'
        },
        createdBy: adminUser._id,
        lastModifiedBy: adminUser._id
      });

      return budget.save();
    });

    const savedBudgets = await Promise.all(budgetPromises);
    console.log(`Created ${savedBudgets.length} budget records:`);

    // Display summary
    savedBudgets.forEach(budget => {
      const usagePercentage = ((budget.spent.total / budget.allocations.total) * 100).toFixed(1);
      console.log(`  ${budget.department}: $${budget.allocations.total.toLocaleString()} (${usagePercentage}% used)`);
    });

    // Create some historical data for the past 3 months
    console.log('\nCreating historical budget data...');
    for (let monthOffset = 1; monthOffset <= 3; monthOffset++) {
      const historicalMonth = currentMonth - monthOffset;
      const historicalYear = historicalMonth < 1 ? currentYear - 1 : currentYear;
      const adjustedMonth = historicalMonth < 1 ? historicalMonth + 12 : historicalMonth;

      const historicalBudgets = departments.map(dept => {
        const premiumBudget = Math.round(dept.totalBudget * 0.6);
        const costOptimizedBudget = Math.round(dept.totalBudget * 0.3);
        const emergencyBudget = Math.round(dept.totalBudget * 0.1);

        // Higher spending for historical periods (70-95%)
        const spendingPercentage = 0.7 + Math.random() * 0.25;
        const totalSpent = Math.round(dept.totalBudget * spendingPercentage);
        const premiumSpent = Math.round(premiumBudget * spendingPercentage);
        const costOptimizedSpent = Math.round(costOptimizedBudget * spendingPercentage);

        const startDate = new Date(historicalYear, adjustedMonth - 1, 1);
        const endDate = new Date(historicalYear, adjustedMonth, 0);

        return new UniversityBudget({
          department: dept.name,
          budgetPeriod: 'monthly',
          period: {
            start: startDate,
            end: endDate,
            month: adjustedMonth,
            year: historicalYear
          },
          allocations: {
            total: dept.totalBudget,
            premium: premiumBudget,
            costOptimized: costOptimizedBudget,
            emergency: emergencyBudget
          },
          spent: {
            total: totalSpent,
            premium: premiumSpent,
            costOptimized: costOptimizedSpent
          },
          limits: {
            userCount: Math.floor(50 + Math.random() * 200),
            requestsPerUser: 100,
            tokensPerUser: 50000
          },
          alerts: {
            enabled: true,
            thresholds: {
              warning: 75,
              critical: 90,
              emergency: 95
            }
          },
          status: Math.random() > 0.3 ? 'active' : 'exceeded',
          autoRenew: true,
          approval: {
            status: 'approved',
            approvedBy: adminUser._id,
            approvedAt: new Date(startDate.getTime() + 7 * 24 * 60 * 60 * 1000), // 7 days after start
            notes: 'Monthly budget allocation approved'
          },
          createdBy: adminUser._id,
          lastModifiedBy: adminUser._id
        });
      });

      await UniversityBudget.insertMany(historicalBudgets);
      console.log(`  Created historical data for ${historicalYear}-${adjustedMonth.toString().padStart(2, '0')}`);
    }

    console.log('\n✅ Real budget data created successfully!');
    console.log(`📊 Total departments: ${departments.length}`);
    console.log(`💰 Total monthly budget: $${departments.reduce((sum, dept) => sum + dept.totalBudget, 0).toLocaleString()}`);
    console.log(`📅 Period: ${currentYear}-${currentMonth.toString().padStart(2, '0')}`);
    console.log(`👤 Created by: ${adminUser.email}`);

  } catch (error) {
    console.error('Error creating budget data:', error);
  } finally {
    await mongoose.disconnect();
  }
}

// Run the script
createRealBudgetData();