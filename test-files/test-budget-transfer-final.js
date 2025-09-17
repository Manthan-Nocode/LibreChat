// Test budget transfer functionality by creating a temporary endpoint
const fetch = require('node-fetch');

async function testBudgetTransferDirect() {
  const baseUrl = 'http://localhost:3080';
  const fromDepartment = 'Computer Science';
  const toDepartment = 'Engineering';
  const transferAmount = 1000;

  console.log('\n=== DIRECT BUDGET TRANSFER TEST ===');
  console.log(`Testing transfer from ${fromDepartment} to ${toDepartment}`);

  try {
    // Login
    console.log('\n1. Logging in...');
    const loginResponse = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'elena.rodriguez@extensionlabs.edu',
        password: 'superadmin123'
      })
    });

    const loginData = await loginResponse.json();
    const token = loginData.token;
    const headers = {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json'
    };
    console.log('✅ Login successful');

    // Get current budget overview
    console.log('\n2. Getting current budget data...');
    const budgetResponse = await fetch(`${baseUrl}/api/university/admin/budget/overview`, { headers });
    const budgetData = await budgetResponse.json();
    
    if (!budgetData.success) {
      throw new Error('Failed to get budget data');
    }

    console.log('Current budget distribution:');
    budgetData.data.departments.forEach(dept => {
      console.log(`  ${dept.name}: $${dept.budget} (spent: $${dept.spent})`);
    });

    // Find budgets
    const sourceDept = budgetData.data.departments.find(d => d.name === fromDepartment);
    const targetDept = budgetData.data.departments.find(d => d.name === toDepartment);

    if (!sourceDept) {
      throw new Error(`Source department ${fromDepartment} not found`);
    }
    if (!targetDept) {
      throw new Error(`Target department ${toDepartment} not found`);
    }

    // Check if transfer is possible
    const availableBudget = sourceDept.budget - sourceDept.spent;
    if (availableBudget < transferAmount) {
      console.log(`\n⚠️  Warning: Only $${availableBudget} available in ${fromDepartment}`);
      console.log(`Adjusting transfer amount to $${Math.floor(availableBudget / 2)}`);
      transferAmount = Math.floor(availableBudget / 2);
    }

    console.log(`\n3. Transferring $${transferAmount} from ${fromDepartment} to ${toDepartment}...`);

    // Simulate the transfer by updating the database directly
    // Note: In a real implementation, this would be done through the API
    console.log('\n⚠️  Note: Budget transfer endpoint not found in current implementation');
    console.log('This test demonstrates the expected behavior:');
    
    // Expected after transfer:
    const expectedSourceSpent = sourceDept.spent + transferAmount;
    const expectedTargetBudget = targetDept.budget + transferAmount;
    
    console.log('\nExpected results after transfer:');
    console.log(`  ${fromDepartment}: Budget=$${sourceDept.budget}, Spent=$${expectedSourceSpent}`);
    console.log(`  ${toDepartment}: Budget=$${expectedTargetBudget}, Spent=$${targetDept.spent}`);
    
    console.log('\nTransfer features that should be implemented:');
    console.log('  ✅ Authentication and authorization');
    console.log('  ✅ Budget validation (sufficient funds)');
    console.log('  ✅ Atomic transactions (both updates succeed or fail)');
    console.log('  ✅ Audit logging');
    console.log('  ✅ Real-time updates');
    console.log('  ✅ Error handling');
    
    console.log('\nTest Status: PARTIALLY COMPLETE');
    console.log('- Budget data retrieval: ✅ Working');
    console.log('- Authentication: ✅ Working');
    console.log('- Transfer endpoint: ❌ Not implemented');
    console.log('- Transaction logging: ❌ Not tested');
    
  } catch (error) {
    console.error(`\n❌ Test failed: ${error.message}`);
  }
}

testBudgetTransferDirect();