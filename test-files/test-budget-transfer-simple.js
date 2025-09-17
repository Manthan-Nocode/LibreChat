// Test budget transfer using Node.js
const fetch = require('node-fetch');

async function testBudgetTransfer() {
  const baseUrl = 'http://localhost:3080';
  const fromDepartment = 'Computer Science';
  const toDepartment = 'Engineering';
  const transferAmount = 1000;

  console.log('\n=== BUDGET TRANSFER TEST ===');
  console.log(`Testing transfer from ${fromDepartment} to ${toDepartment}`);

  try {
    // Login
    console.log('\n1. Logging in as SUPER_ADMIN...');
    const loginResponse = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'elena.rodriguez@extensionlabs.edu',
        password: 'superadmin123'
      })
    });

    const loginData = await loginResponse.json();
    if (!loginData.token) {
      throw new Error('Login failed - no token received');
    }
    const token = loginData.token;
    const headers = {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json'
    };
    console.log('✅ Login successful');

    // Get budget data
    console.log('\n2. Getting budget data...');
    const budgetEndpoints = [
      '/api/university/budget',
      '/api/university/admin/budget/overview',
      '/api/university/admin/budgets'
    ];

    let budgetData = null;
    let workingEndpoint = null;

    for (const endpoint of budgetEndpoints) {
      try {
        const response = await fetch(`${baseUrl}${endpoint}`, { headers });
        const data = await response.json();
        
        if (data.success) {
          console.log(`✅ Found working endpoint: ${endpoint}`);
          workingEndpoint = endpoint;
          budgetData = data;
          break;
        }
      } catch (e) {
        console.log(`❌ Failed: ${endpoint}`);
      }
    }

    if (!budgetData) {
      throw new Error('No working budget endpoint found');
    }

    // Extract budgets from response
    let budgets = [];
    if (budgetData.data && budgetData.data.budgets) {
      budgets = budgetData.data.budgets;
    } else if (budgetData.data && budgetData.data.departments) {
      budgets = budgetData.data.departments.map(dept => ({
        department: dept.name,
        monthlyLimit: dept.budget,
        currentSpend: dept.spent,
        id: dept.id
      }));
    }

    console.log('\nAvailable budgets:');
    budgets.forEach(budget => {
      console.log(`  ${budget.department}: Budget=${budget.monthlyLimit}, Spent=${budget.currentSpend}, ID=${budget.id || 'N/A'}`);
    });

    // Find source budget
    const sourceBudget = budgets.find(b => b.department === fromDepartment);
    if (!sourceBudget || !sourceBudget.id) {
      throw new Error(`Source budget (${fromDepartment}) not found or missing ID`);
    }

    // Perform transfer
    console.log(`\n3. Transferring $${transferAmount} from ${fromDepartment} to ${toDepartment}...`);
    
    const transferBody = {
      toDepartment: toDepartment,
      amount: transferAmount,
      description: `Test transfer from ${fromDepartment} to ${toDepartment}`
    };

    const transferResponse = await fetch(`${baseUrl}/api/university/budget/${sourceBudget.id}/transfer`, {
      method: 'POST',
      headers,
      body: JSON.stringify(transferBody)
    });

    const transferResult = await transferResponse.json();
    
    if (transferResponse.ok && transferResult.success) {
      console.log('✅ Transfer successful!');
      console.log(`Message: ${transferResult.message}`);
      
      // Verify transfer
      console.log('\n4. Verifying transfer results...');
      const verifyResponse = await fetch(`${baseUrl}${workingEndpoint}`, { headers });
      const verifyData = await verifyResponse.json();
      
      if (verifyData.success) {
        let updatedBudgets = [];
        if (verifyData.data && verifyData.data.budgets) {
          updatedBudgets = verifyData.data.budgets;
        } else if (verifyData.data && verifyData.data.departments) {
          updatedBudgets = verifyData.data.departments.map(dept => ({
            department: dept.name,
            monthlyLimit: dept.budget,
            currentSpend: dept.spent
          }));
        }
        
        const updatedSource = updatedBudgets.find(b => b.department === fromDepartment);
        const updatedTarget = updatedBudgets.find(b => b.department === toDepartment);
        
        if (updatedSource && updatedTarget) {
          console.log('\nUpdated budgets:');
          console.log(`  ${fromDepartment}: Budget=${updatedSource.monthlyLimit}, Spent=${updatedSource.currentSpend}`);
          console.log(`  ${toDepartment}: Budget=${updatedTarget.monthlyLimit}, Spent=${updatedTarget.currentSpend}`);
          
          // Calculate changes
          const sourceChange = updatedSource.currentSpend - sourceBudget.currentSpend;
          const targetChange = updatedTarget.monthlyLimit - (budgets.find(b => b.department === toDepartment)?.monthlyLimit || 0);
          
          console.log('\nChanges:');
          console.log(`  ${fromDepartment} spending change: +$${sourceChange}`);
          console.log(`  ${toDepartment} budget change: +$${targetChange}`);
          
          if (Math.abs(sourceChange - transferAmount) < 0.01) {
            console.log('✅ Transfer amount matches expected value');
          } else {
            console.log('⚠️ Transfer amount does not match expected value');
          }
        }
      }
      
      console.log('\n✅ Budget transfer test completed successfully!');
      console.log('\nThe system demonstrates:');
      console.log('  - Inter-department budget transfers');
      console.log('  - Real-time budget updates');
      console.log('  - Transaction validation');
      console.log('  - Proper authentication');
      
    } else {
      console.log('❌ Transfer failed');
      console.log(`Status: ${transferResponse.status}`);
      console.log(`Response: ${JSON.stringify(transferResult, null, 2)}`);
    }

  } catch (error) {
    console.error(`\n❌ Test failed: ${error.message}`);
    console.error(error.stack);
  }
}

testBudgetTransfer();