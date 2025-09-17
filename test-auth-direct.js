/**
 * Direct authentication test
 * Test the authentication flow step by step
 */

console.log('🔍 Direct Authentication Test');
console.log('==============================');

// Test 1: Direct login
async function testDirectLogin() {
  console.log('\n🔐 Testing Direct Login...');

  try {
    const response = await fetch('/api/auth/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email: 'manthantiwari@zohomail.in',
        password: 'Man@2023than'
      })
    });

    console.log('Response status:', response.status);
    console.log('Response headers:', [...response.headers.entries()]);

    const data = await response.json();
    console.log('Response data:', data);

    if (data.token) {
      console.log('✅ Login successful - received token');
      return data.token;
    } else {
      console.log('❌ Login failed - no token');
      console.log('Error message:', data.message);
      return null;
    }
  } catch (error) {
    console.error('❌ Login request failed:', error);
    return null;
  }
}

// Test 2: Test user endpoint with token
async function testUserEndpoint(token) {
  console.log('\n👤 Testing User Endpoint...');

  try {
    const response = await fetch('/api/user', {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      }
    });

    console.log('Response status:', response.status);
    console.log('Response headers:', [...response.headers.entries()]);

    const data = await response.json();
    console.log('Response data:', data);

    if (response.status === 200) {
      console.log('✅ User endpoint successful');
      return true;
    } else {
      console.log('❌ User endpoint failed');
      console.log('Error:', data.message);
      return false;
    }
  } catch (error) {
    console.error('❌ User endpoint request failed:', error);
    return false;
  }
}

// Test 3: Test with cookies
async function testWithCookies() {
  console.log('\n🍪 Testing with Cookies...');

  try {
    // First login to get cookies
    const loginResponse = await fetch('/api/auth/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      credentials: 'include', // Important for cookies
      body: JSON.stringify({
        email: 'manthantiwari@zohomail.in',
        password: 'Man@2023than'
      })
    });

    console.log('Login with cookies status:', loginResponse.status);
    console.log('Set-Cookie headers:', loginResponse.headers.get('set-cookie'));

    const loginData = await loginResponse.json();
    console.log('Login data:', loginData);

    // Now test user endpoint with cookies
    const userResponse = await fetch('/api/user', {
      method: 'GET',
      credentials: 'include' // Important for cookies
    });

    console.log('User endpoint with cookies status:', userResponse.status);
    const userData = await userResponse.json();
    console.log('User data with cookies:', userData);

    if (userResponse.status === 200) {
      console.log('✅ Cookie-based authentication successful');
      return true;
    } else {
      console.log('❌ Cookie-based authentication failed');
      return false;
    }
  } catch (error) {
    console.error('❌ Cookie test failed:', error);
    return false;
  }
}

// Test 4: Check if unified auth is working
async function testUnifiedAuth() {
  console.log('\n🔗 Testing Unified Auth...');

  try {
    // Test the unified auth endpoint
    const response = await fetch('/api/auth/check', {
      method: 'GET',
      credentials: 'include'
    });

    console.log('Unified auth check status:', response.status);
    if (response.status === 200) {
      const data = await response.json();
      console.log('Unified auth data:', data);
      return true;
    } else {
      console.log('Unified auth not available or failed');
      return false;
    }
  } catch (error) {
    console.log('Unified auth endpoint not available');
    return false;
  }
}

// Test 5: Manual JWT verification
async function testJWTVerification(token) {
  console.log('\n🔍 Testing JWT Verification...');

  if (!token) {
    console.log('❌ No token to verify');
    return false;
  }

  try {
    // Parse JWT token
    const parts = token.split('.');
    if (parts.length !== 3) {
      console.log('❌ Invalid JWT format');
      return false;
    }

    const header = JSON.parse(atob(parts[0]));
    const payload = JSON.parse(atob(parts[1]));

    console.log('JWT Header:', header);
    console.log('JWT Payload:', payload);

    // Check expiration
    if (payload.exp) {
      const now = Math.floor(Date.now() / 1000);
      console.log('Token expires:', new Date(payload.exp * 1000));
      console.log('Current time:', new Date(now * 1000));
      console.log('Token is', now < payload.exp ? 'valid' : 'expired');
    }

    // Check if it has required claims
    if (!payload.sub && !payload.userId && !payload.id) {
      console.log('❌ Token missing user identifier');
      return false;
    }

    console.log('✅ JWT format is valid');
    return true;
  } catch (error) {
    console.log('❌ JWT verification failed:', error.message);
    return false;
  }
}

// Main test function
async function runAllTests() {
  console.log('🚀 Running comprehensive authentication tests...\n');

  // Test 1: Direct login
  const token = await testDirectLogin();

  if (token) {
    // Test 2: Test user endpoint
    await testUserEndpoint(token);

    // Test 5: JWT verification
    await testJWTVerification(token);
  }

  // Test 3: Cookie-based auth
  await testWithCookies();

  // Test 4: Unified auth
  await testUnifiedAuth();

  console.log('\n✅ All tests completed!');
  console.log('\n📝 Next Steps:');
  console.log('1. Check which tests passed/failed');
  console.log('2. If JWT token works but cookies fail, it\'s a cookie issue');
  console.log('3. If cookies work but JWT fails, it\'s a token issue');
  console.log('4. If both fail, it\'s a server-side authentication issue');
}

// Auto-run the tests
runAllTests();

console.log('\n🛠️  Available commands:');
console.log('  testDirectLogin() - Test direct login');
console.log('  testUserEndpoint(token) - Test user endpoint');
console.log('  testWithCookies() - Test with cookies');
console.log('  testUnifiedAuth() - Test unified auth');

// Make functions available globally
window.authTest = {
  testDirectLogin,
  testUserEndpoint,
  testWithCookies,
  testUnifiedAuth,
  testJWTVerification,
  runAllTests
};