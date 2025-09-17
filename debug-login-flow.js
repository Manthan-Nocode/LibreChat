/**
 * Debug login flow script
 * This will help identify why login succeeds but then immediately fails
 */

console.log('🔍 Debug Login Flow Analysis');
console.log('==========================');

// 1. Check if we can access the login endpoint
function testLoginEndpoint() {
  console.log('\n🌐 Testing Login Endpoint...');

  fetch('/api/auth/login', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      email: 'manthantiwari@zohomail.in',
      password: 'Man@2023than'
    })
  })
  .then(response => {
    console.log('Login response status:', response.status);
    console.log('Login response headers:', [...response.headers.entries()]);
    return response.json();
  })
  .then(data => {
    console.log('Login response data:', data);

    // If we get a token, test it
    if (data.token) {
      console.log('\n✅ Login successful - testing token...');
      testToken(data.token);
    } else {
      console.log('❌ Login failed - no token received');
    }
  })
  .catch(error => {
    console.error('❌ Login request failed:', error);
  });
}

// 2. Test the received token
function testToken(token) {
  console.log('\n🔑 Testing Token Validation...');

  // Test with a protected endpoint
  fetch('/api/user', {
    method: 'GET',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json'
    }
  })
  .then(response => {
    console.log('Token test response status:', response.status);
    console.log('Token test response headers:', [...response.headers.entries()]);
    return response.json();
  })
  .then(data => {
    console.log('Token test response data:', data);

    if (response.status === 200) {
      console.log('✅ Token is valid');
    } else {
      console.log('❌ Token validation failed');
    }
  })
  .catch(error => {
    console.error('❌ Token test request failed:', error);
  });
}

// 3. Check current authentication state
function checkCurrentAuthState() {
  console.log('\n📊 Current Authentication State...');

  // Check localStorage
  console.log('localStorage items:');
  Object.keys(localStorage).forEach(key => {
    console.log(`  ${key}: ${localStorage.getItem(key)}`);
  });

  // Check sessionStorage
  console.log('\nsessionStorage items:');
  Object.keys(sessionStorage).forEach(key => {
    console.log(`  ${key}: ${sessionStorage.getItem(key)}`);
  });

  // Check cookies
  console.log('\nCookies:');
  document.cookie.split(';').forEach(cookie => {
    console.log(`  ${cookie.trim()}`);
  });

  // Check if we're authenticated in React state
  console.log('\nReact state check:');
  if (window.__REACT_DEVTOOLS_GLOBAL_HOOK__) {
    console.log('React DevTools detected - state may be visible there');
  }
}

// 4. Check for any authentication errors in console
function checkForAuthErrors() {
  console.log('\n🚨 Checking for Authentication Errors...');

  // Look for error messages in the page
  const errorElements = document.querySelectorAll('[class*="error"], [class*="warning"], [class*="alert"]');
  if (errorElements.length > 0) {
    console.log('Found error/warning elements:');
    errorElements.forEach((el, index) => {
      console.log(`  ${index + 1}. ${el.textContent.trim()}`);
    });
  } else {
    console.log('No obvious error elements found');
  }

  // Check for the specific error message
  const pageContent = document.body.textContent;
  const errorMsg = 'Unable to login with the information provided';
  if (pageContent.includes(errorMsg)) {
    console.log('❌ Found the specific login error message on page');

    // Find where it's displayed
    const elements = Array.from(document.querySelectorAll('*'));
    const errorElement = elements.find(el => el.textContent.includes(errorMsg));
    if (errorElement) {
      console.log('Error message found in element:', errorElement);
      console.log('Element classes:', errorElement.className);
      console.log('Element ID:', errorElement.id);
    }
  } else {
    console.log('✅ Specific login error message not found on page');
  }
}

// 5. Test network requests for authentication issues
function testNetworkRequests() {
  console.log('\n🌐 Testing Network Requests...');

  // Monitor failed requests
  const originalFetch = window.fetch;
  window.fetch = function(...args) {
    console.log('📡 Fetch request:', args);
    return originalFetch.apply(this, args)
      .then(response => {
        if (!response.ok) {
          console.log('❌ Failed response:', response.status, response.url);
          response.clone().text().then(text => {
            console.log('Failed response body:', text);
          });
        }
        return response;
      })
      .catch(error => {
        console.log('❌ Fetch error:', error);
        throw error;
      });
  };
}

// 6. Check authentication cookies
function checkAuthCookies() {
  console.log('\n🍪 Checking Authentication Cookies...');

  const cookies = document.cookie.split(';').map(cookie => {
    const [name, value] = cookie.trim().split('=');
    return { name, value };
  });

  const authCookies = cookies.filter(cookie =>
    cookie.name.toLowerCase().includes('token') ||
    cookie.name.toLowerCase().includes('auth') ||
    cookie.name.toLowerCase().includes('session')
  );

  if (authCookies.length > 0) {
    console.log('Auth-related cookies found:');
    authCookies.forEach(cookie => {
      console.log(`  ${cookie.name}: ${cookie.value}`);
    });
  } else {
    console.log('No auth-related cookies found');
  }
}

// 7. Check if JWT token is properly formatted
function checkJWTFormat(token) {
  console.log('\n🔍 Checking JWT Token Format...');

  if (!token) {
    console.log('❌ No token provided');
    return;
  }

  const parts = token.split('.');
  if (parts.length !== 3) {
    console.log('❌ Invalid JWT format - expected 3 parts, got', parts.length);
    return;
  }

  try {
    const header = JSON.parse(atob(parts[0]));
    const payload = JSON.parse(atob(parts[1]));

    console.log('✅ JWT format is valid');
    console.log('Header:', header);
    console.log('Payload:', payload);

    // Check expiration
    if (payload.exp) {
      const now = Math.floor(Date.now() / 1000);
      const expiresAt = new Date(payload.exp * 1000);
      console.log('Token expires at:', expiresAt);
      console.log('Token is', now < payload.exp ? 'valid' : 'expired');
    }

  } catch (error) {
    console.log('❌ Failed to parse JWT:', error.message);
  }
}

// Main function to run all tests
function runAllTests() {
  console.log('🚀 Running comprehensive login flow tests...\n');

  checkCurrentAuthState();
  checkForAuthErrors();
  checkAuthCookies();
  testNetworkRequests();

  // Only test login if we're not already logged in
  const hasToken = localStorage.getItem('token') ||
                   document.cookie.includes('token') ||
                   document.cookie.includes('refreshToken');

  if (!hasToken) {
    console.log('\n🔐 No existing token found - testing login...');
    setTimeout(() => {
      testLoginEndpoint();
    }, 1000);
  } else {
    console.log('\n🔐 Existing token found - testing validation...');
    const existingToken = localStorage.getItem('token') ||
                         document.cookie.split(';').find(c => c.trim().startsWith('token='))?.split('=')[1];
    if (existingToken) {
      checkJWTFormat(existingToken);
      testToken(existingToken);
    }
  }
}

// Auto-run the tests
runAllTests();

console.log('\n📝 Debug Instructions:');
console.log('1. Run this script while on the login page');
console.log('2. Note all authentication-related data');
console.log('3. Login manually and observe the console output');
console.log('4. The script will automatically test the token');
console.log('5. Look for any failed requests or validation errors');

console.log('\n🛠️  Available commands:');
console.log('  testLoginEndpoint() - Test login endpoint');
console.log('  testToken(token) - Test token validation');
console.log('  checkCurrentAuthState() - Check current auth state');

// Make functions available globally
window.loginDebug = {
  testLoginEndpoint,
  testToken,
  checkCurrentAuthState,
  checkForAuthErrors,
  checkAuthCookies,
  checkJWTFormat,
  runAllTests
};