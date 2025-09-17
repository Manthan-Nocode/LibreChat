// Test actual budget endpoint
const fetch = require('node-fetch');

async function testBudgetEndpoint() {
  const baseUrl = 'http://localhost:3080';
  
  try {
    // Login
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

    // Test budget endpoint directly
    console.log('Testing /api/university/budget endpoint...');
    const response = await fetch(`${baseUrl}/api/university/budget`, { headers });
    
    console.log('Status:', response.status);
    const text = await response.text();
    console.log('Response length:', text.length);
    
    try {
      const data = JSON.parse(text);
      console.log('Success:', data.success);
      if (data.success && data.data) {
        console.log('Budgets count:', data.data.budgets?.length || 0);
        if (data.data.budgets && data.data.budgets.length > 0) {
          console.log('Sample budget:');
          const sample = data.data.budgets[0];
          console.log('  Department:', sample.department);
          console.log('  ID:', sample.id);
          console.log('  Monthly Limit:', sample.monthlyLimit);
          console.log('  Current Spend:', sample.currentSpend);
        }
      }
    } catch (e) {
      console.log('Failed to parse JSON');
      console.log('First 200 chars:', text.substring(0, 200));
    }
    
  } catch (error) {
    console.error('Error:', error.message);
  }
}

testBudgetEndpoint();