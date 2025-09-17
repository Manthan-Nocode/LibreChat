/**
 * Test the token fix
 * This script tests if the Authorization header is now being sent correctly
 */

console.log('🔧 Testing Token Fix');
console.log('======================');

// Test 1: Check if token is being stored correctly
function checkTokenStorage() {
  console.log('\n💾 Checking Token Storage...');

  const localStorageToken = localStorage.getItem('token');
  const sessionStorageToken = sessionStorage.getItem('token');

  console.log('localStorage token:', localStorageToken ? '✅ Found' : '❌ Not found');
  console.log('sessionStorage token:', sessionStorageToken ? '✅ Found' : '❌ Not found');

  if (localStorageToken) {
    console.log('Token length:', localStorageToken.length);
    console.log('Token preview:', localStorageToken.substring(0, 20) + '...');
  }

  return localStorageToken || sessionStorageToken;
}

// Test 2: Check if axios has the token set
function checkAxiosToken() {
  console.log('\n🔍 Checking Axios Token...');

  // This might not be directly accessible, but we can check if axios is configured
  if (window.axios && window.axios.defaults) {
    const authHeader = window.axios.defaults.headers.common['Authorization'];
    console.log('Axios Authorization header:', authHeader ? '✅ Set' : '❌ Not set');
    if (authHeader) {
      console.log('Auth header value:', authHeader);
    }
  } else {
    console.log('❌ Axios not accessible from window');
  }
}

// Test 3: Test API call with token
async function testAPICall() {
  console.log('\n🌐 Testing API Call...');

  const token = checkTokenStorage();
  if (!token) {
    console.log('❌ No token found - cannot test API call');
    return;
  }

  try {
    console.log('Making API call to /api/user...');
    const response = await fetch('/api/user', {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      }
    });

    console.log('Response status:', response.status);
    console.log('Response headers:', [...response.headers.entries()]);

    if (response.status === 200) {
      const data = await response.json();
      console.log('✅ API call successful!');
      console.log('User data:', data);
      return true;
    } else {
      const data = await response.json();
      console.log('❌ API call failed');
      console.log('Error data:', data);
      return false;
    }
  } catch (error) {
    console.error('❌ API call error:', error);
    return false;
  }
}

// Test 4: Test axios interceptor
async function testAxiosInterceptor() {
  console.log('\n🔧 Testing Axios Interceptor...');

  try {
    // Try to access axios from the window if available
    const axios = window.axios || (window.globalThis && window.globalThis.axios);
    if (!axios) {
      console.log('❌ Axios not accessible from window');
      return;
    }

    console.log('Making axios request to /api/user...');
    const response = await axios.get('/api/user');

    console.log('✅ Axios request successful!');
    console.log('Response status:', response.status);
    console.log('Response data:', response.data);
    return true;
  } catch (error) {
    console.log('❌ Axios request failed');
    console.log('Error:', error.message);
    if (error.response) {
      console.log('Error status:', error.response.status);
      console.log('Error data:', error.response.data);
    }
    return false;
  }
}

// Test 5: Check network requests
function monitorNetworkRequests() {
  console.log('\n📡 Monitoring Network Requests...');

  // Override fetch to monitor requests
  const originalFetch = window.fetch;
  window.fetch = function(...args) {
    const url = args[0];
    const options = args[1] || {};

    console.log(`📡 Fetch request to: ${url}`);
    if (options.headers) {
      console.log(`   Authorization header: ${options.headers.Authorization || options.headers.authorization || 'Not set'}`);
    }

    return originalFetch.apply(this, args)
      .then(response => {
        console.log(`   Response status: ${response.status}`);
        if (!response.ok) {
          console.log(`   ❌ Request failed: ${response.status} ${response.statusText}`);
        }
        return response;
      })
      .catch(error => {
        console.log(`   ❌ Request error: ${error.message}`);
        throw error;
      });
  };

  console.log('✅ Network monitoring enabled');
}

// Main test function
async function runTests() {
  console.log('🚀 Running token fix tests...\n');

  monitorNetworkRequests();

  // Wait a bit for monitoring to start
  setTimeout(async () => {
    const token = checkTokenStorage();
    checkAxiosToken();

    if (token) {
      await testAPICall();
      await testAxiosInterceptor();
    } else {
      console.log('\n⚠️  No token found. Please login first and then run this test.');
    }

    console.log('\n✅ Tests completed!');
    console.log('\n📝 Results:');
    console.log('- If API calls work, the fix is successful');
    console.log('- If you still see 401 errors, there may be a backend issue');
    console.log('- Check browser DevTools > Network tab for request details');
  }, 1000);
}

// Auto-run the tests
runTests();

console.log('\n🛠️  Available commands:');
console.log('  checkTokenStorage() - Check token storage');
console.log('  testAPICall() - Test API call');
console.log('  testAxiosInterceptor() - Test axios interceptor');

// Make functions available globally
window.tokenFixTest = {
  checkTokenStorage,
  checkAxiosToken,
  testAPICall,
  testAxiosInterceptor,
  runTests
};