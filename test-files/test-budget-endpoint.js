// Test budget endpoint
const fetch = require('node-fetch');

async function testBudgetEndpoint() {
  try {
    // Login
    const loginResponse = await fetch('http://localhost:3080/api/auth/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        email: 'elena.rodriguez@extensionlabs.edu',
        password: 'superadmin123'
      })
    });

    const loginData = await loginResponse.json();
    const token = loginData.token;

    console.log('Login successful:', loginData.success);

    // Get budget data
    const budgetResponse = await fetch('http://localhost:3080/api/university/budget', {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      }
    });

    const budgetData = await budgetResponse.json();
    console.log('Budget endpoint response:', budgetData.success);
    
    if (budgetData.success && budgetData.data && budgetData.data.budgets) {
      console.log('Budgets found:', budgetData.data.budgets.length);
      budgetData.data.budgets.forEach(budget => {
        console.log(`  ${budget.department}: ID=${budget.id}, Budget=${budget.monthlyLimit}`);
      });
    } else {
      console.log('Budget data structure:', JSON.stringify(budgetData, null, 2));
    }
  } catch (error) {
    console.error('Error:', error.message);
  }
}

testBudgetEndpoint();