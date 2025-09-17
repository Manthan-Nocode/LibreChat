const fetch = require('node-fetch');

async function testUniversityAccess() {
  try {
    console.log('=== Testing University Admin Access Flow ===');

    // Step 1: Login to get token
    console.log('\n1. Logging in...');
    const loginResponse = await fetch('http://localhost:3090/api/auth/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        email: 'manthantiwari@zohomail.in',
        password: 'Man@2023than'
      })
    });

    console.log('Login status:', loginResponse.status);
    const loginData = await loginResponse.json();

    if (!loginResponse.ok) {
      console.log('Login failed:', loginData);
      return;
    }

    console.log('Login successful!');
    const { token, user } = loginData;

    // Step 2: Test university verification (this is what the frontend auth hook calls)
    console.log('\n2. Testing university verification endpoint...');
    const verifyResponse = await fetch('http://localhost:3090/api/university/admin/verify-access', {
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      }
    });

    console.log('University verify status:', verifyResponse.status);
    const verifyData = await verifyResponse.json();
    console.log('University verify response:', verifyData);

    // Step 3: Test university endpoints that might be causing issues
    console.log('\n3. Testing university budget endpoint...');
    const budgetResponse = await fetch('http://localhost:3090/api/university/admin/budget/overview', {
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      }
    });

    console.log('Budget endpoint status:', budgetResponse.status);
    if (!budgetResponse.ok) {
      const budgetError = await budgetResponse.json();
      console.log('Budget endpoint error:', budgetError);
    } else {
      const budgetData = await budgetResponse.json();
      console.log('Budget endpoint success:', budgetData.success);
    }

    // Step 4: Test with an expired/invalid token to see error handling
    console.log('\n4. Testing with invalid token...');
    const invalidResponse = await fetch('http://localhost:3090/api/university/admin/verify-access', {
      headers: {
        'Authorization': 'Bearer invalid_token_here',
        'Content-Type': 'application/json'
      }
    });

    console.log('Invalid token status:', invalidResponse.status);
    const invalidData = await invalidResponse.json();
    console.log('Invalid token response:', invalidData);

    // Step 5: Test without any token
    console.log('\n5. Testing without token...');
    const noTokenResponse = await fetch('http://localhost:3090/api/university/admin/verify-access', {
      headers: {
        'Content-Type': 'application/json'
      }
    });

    console.log('No token status:', noTokenResponse.status);
    const noTokenData = await noTokenResponse.json();
    console.log('No token response:', noTokenData);

    console.log('\n=== Test Complete ===');

  } catch (error) {
    console.error('Test error:', error.message);
  }
}

testUniversityAccess();