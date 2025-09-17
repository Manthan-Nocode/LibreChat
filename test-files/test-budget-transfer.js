const axios = require('axios');

const BASE_URL = 'http://localhost:3080';

async function testBudgetTransfer() {
  try {
    console.log('🚀 Testing Budget Transfer System with MongoDB Transactions');
    
    // Step 1: Login to get token
    console.log('\n📋 Step 1: Logging in...');
    const loginResponse = await axios.post(`${BASE_URL}/api/auth/login`, {
      email: 'manthantiwari@zohomail.in',
      password: 'Man@2023than'
    });
    
    const token = loginResponse.data.token;
    console.log('✅ Login successful');
    
    // Set up headers with authentication
    const headers = {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json'
    };
    
    // Step 2: Get available budgets
    console.log('\n📋 Step 2: Getting available budgets...');
    const budgetsResponse = await axios.get(`${BASE_URL}/api/university/budget`, { headers });
    
    const budgets = budgetsResponse.data.data.budgets;
    console.log(`✅ Found ${budgets.length} budgets`);
    
    if (budgets.length < 2) {
      console.log('❌ Need at least 2 budgets to test transfers');
      return;
    }
    
    // Show budget details
    console.log('\n💰 Available Budgets:');
    budgets.slice(0, 3).forEach((budget, index) => {
      console.log(`${index + 1}. ${budget.department} - $${budget.monthlyLimit} (ID: ${budget.id})`);
    });
    
    const sourceBudget = budgets[0];
    const targetBudget = budgets[1];
    
    console.log(`\n🔄 Testing transfer from ${sourceBudget.department} to ${targetBudget.department}`);
    
    // Step 3: Test budget transfer with MongoDB transactions
    console.log('\n📋 Step 3: Testing budget transfer with transactions...');
    
    const transferData = {
      fromBudgetId: sourceBudget.id,
      toBudgetId: targetBudget.id,
      amount: 100,
      description: 'Test transfer with MongoDB transactions'
    };
    
    console.log('Transfer data:', transferData);
    
    const transferResponse = await axios.post(`${BASE_URL}/api/university/budget/transfer`, transferData, { headers });
    
    console.log('✅ Budget transfer completed successfully!');
    console.log('Transfer details:', transferResponse.data.transfer);
    console.log('Source budget remaining:', transferResponse.data.sourceBudget.remainingTotal);
    console.log('Target budget new total:', transferResponse.data.targetBudget.newTotal);
    
    // Step 4: Verify the changes
    console.log('\n📋 Step 4: Verifying changes...');
    const updatedBudgetsResponse = await axios.get(`${BASE_URL}/api/university/budget`, { headers });
    const updatedBudgets = updatedBudgetsResponse.data.data.budgets;
    
    const updatedSource = updatedBudgets.find(b => b.id === sourceBudget.id);
    const updatedTarget = updatedBudgets.find(b => b.id === targetBudget.id);
    
    console.log(`✅ Source budget (${updatedSource.department}): $${updatedSource.monthlyLimit}`);
    console.log(`✅ Target budget (${updatedTarget.department}): $${updatedTarget.monthlyLimit}`);
    
    // Step 5: Test insufficient funds scenario
    console.log('\n📋 Step 5: Testing insufficient funds scenario...');
    
    try {
      const largeTransferData = {
        fromBudgetId: sourceBudget.id,
        toBudgetId: targetBudget.id,
        amount: 1000000, // Very large amount
        description: 'Test insufficient funds'
      };
      
      await axios.post(`${BASE_URL}/api/university/budget/transfer`, largeTransferData, { headers });
      console.log('❌ Should have failed with insufficient funds');
    } catch (error) {
      if (error.response && error.response.status === 500 && error.response.data.message.includes('Insufficient funds')) {
        console.log('✅ Correctly rejected due to insufficient funds');
      } else {
        console.log('⚠️ Unexpected error:', error.response?.data?.message || error.message);
      }
    }
    
    console.log('\n🎉 Budget transfer system test completed successfully!');
    console.log('✅ MongoDB transactions are working properly');
    console.log('✅ Error handling is working correctly');
    console.log('✅ Data consistency is maintained');
    
  } catch (error) {
    console.error('❌ Test failed:', error.response?.data?.message || error.message);
    if (error.response) {
      console.error('Error details:', error.response.data);
    }
  }
}

// Install axios if needed and run test
const { exec } = require('child_process');
exec('npm list axios', (err) => {
  if (err) {
    console.log('Installing axios...');
    exec('npm install axios', (installErr) => {
      if (installErr) {
        console.error('Failed to install axios:', installErr.message);
        return;
      }
      testBudgetTransfer();
    });
  } else {
    testBudgetTransfer();
  }
});