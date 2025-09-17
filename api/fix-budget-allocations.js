const mongoose = require('mongoose');
const UniversityBudget = require('./models/university/UniversityBudget');

// MongoDB connection
const mongoURI = process.env.MONGODB_URI || 'mongodb://localhost:27017/librechat';

async function fixBudgetAllocations() {
  try {
    await mongoose.connect(mongoURI);
    console.log('Connected to MongoDB');

    // Find all budgets with invalid allocations
    const invalidBudgets = await UniversityBudget.find({
      $or: [
        { 'allocations.emergency': { $exists: false } },
        { 'allocations.emergency': null }
      ]
    });

    console.log(`Found ${invalidBudgets.length} budgets with missing emergency allocations`);

    let fixedCount = 0;
    for (const budget of invalidBudgets) {
      try {
        // Set emergency to 0 if it doesn't exist
        if (!budget.allocations.emergency && budget.allocations.emergency !== 0) {
          budget.allocations.emergency = 0;
        }

        // Recalculate total to ensure consistency
        const calculatedTotal = budget.allocations.premium + budget.allocations.costOptimized + budget.allocations.emergency;
        budget.allocations.total = calculatedTotal;

        await budget.save();
        console.log(`Fixed budget for ${budget.department} (${budget._id})`);
        fixedCount++;
      } catch (error) {
        console.error(`Failed to fix budget ${budget._id}:`, error.message);
      }
    }

    console.log(`\nFixed ${fixedCount} out of ${invalidBudgets.length} invalid budgets`);

    // Also check for budgets where total != premium + costOptimized + emergency
    const inconsistentBudgets = await UniversityBudget.find({
      $expr: {
        $ne: [
          '$allocations.total',
          { $add: ['$allocations.premium', '$allocations.costOptimized', '$allocations.emergency'] }
        ]
      }
    });

    console.log(`\nFound ${inconsistentBudgets.length} budgets with inconsistent totals`);

    let recalculatedCount = 0;
    for (const budget of inconsistentBudgets) {
      try {
        const calculatedTotal = budget.allocations.premium + budget.allocations.costOptimized + budget.allocations.emergency;
        budget.allocations.total = calculatedTotal;
        await budget.save();
        console.log(`Recalculated total for ${budget.department} (${budget._id}): ${calculatedTotal}`);
        recalculatedCount++;
      } catch (error) {
        console.error(`Failed to recalculate budget ${budget._id}:`, error.message);
      }
    }

    console.log(`\nRecalculated ${recalculatedCount} out of ${inconsistentBudgets.length} inconsistent budgets`);
    console.log(`\nTotal fixes: ${fixedCount + recalculatedCount}`);

  } catch (error) {
    console.error('Error:', error);
  } finally {
    await mongoose.disconnect();
    console.log('Disconnected from MongoDB');
  }
}

// Run the fix
fixBudgetAllocations();