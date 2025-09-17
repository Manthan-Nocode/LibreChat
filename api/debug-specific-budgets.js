const mongoose = require('mongoose');
const UniversityBudget = require('./models/university/UniversityBudget');

// MongoDB connection
const mongoURI = process.env.MONGODB_URI || 'mongodb://localhost:27017/librechat';

async function debugSpecificBudgets() {
  try {
    await mongoose.connect(mongoURI);
    console.log('Connected to MongoDB');

    // Check the specific budget IDs from the error logs
    const budgetIds = [
      '68aa571cd05df5e5cf52da0b',
      '68aa571cd05df5e5cf52da0a',
      '68aa571cd05df5e5cf52da08',
      '68aa571cd05df5e5cf52da09'
    ];

    console.log('Checking specific budget IDs...');

    for (const id of budgetIds) {
      try {
        const budget = await UniversityBudget.findById(id);
        if (budget) {
          console.log(`\nBudget ${id}:`);
          console.log('Department:', budget.department);
          console.log('Allocations:', budget.allocations);
          console.log('Status:', budget.status);

          // Calculate totals
          const calculatedTotal = budget.allocations.premium + budget.allocations.costOptimized + (budget.allocations.emergency || 0);
          console.log('Calculated total:', calculatedTotal);
          console.log('Stored total:', budget.allocations.total);
          console.log('Difference:', Math.abs(budget.allocations.total - calculatedTotal));

          // Check validation
          const operationalTotal = budget.allocations.premium + budget.allocations.costOptimized;
          console.log('Operational total (premium + costOptimized):', operationalTotal);
          console.log('Is operational > total?', operationalTotal > budget.allocations.total);

          // Try to save and see what happens
          try {
            await budget.save();
            console.log('✅ Budget saved successfully');
          } catch (saveError) {
            console.log('❌ Save failed:', saveError.message);
          }
        } else {
          console.log(`Budget ${id} not found`);
        }
      } catch (error) {
        console.error(`Error checking budget ${id}:`, error.message);
      }
    }

  } catch (error) {
    console.error('Error:', error);
  } finally {
    await mongoose.disconnect();
    console.log('Disconnected from MongoDB');
  }
}

// Run the debug
debugSpecificBudgets();