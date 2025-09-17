/**
 * Final Authentication Debug Script
 * This script will help identify the exact cause of authentication persistence
 */

console.log('🔍 FINAL Authentication Debug Analysis');
console.log('=====================================');

// 1. Check current authentication state
console.log('\n📋 Current Authentication State:');
console.log('Current URL:', window.location.href);
console.log('Current path:', window.location.pathname);

// 2. Check for any authentication-related data in all storage locations
function checkAllAuthData() {
  console.log('\n🔍 Comprehensive Authentication Data Check:');

  // localStorage
  console.log('\n💾 localStorage:');
  const localStorageItems = Object.keys(localStorage);
  localStorageItems.forEach(key => {
    const value = localStorage.getItem(key);
    const isAuthRelated = key.toLowerCase().includes('auth') ||
                         key.toLowerCase().includes('token') ||
                         key.toLowerCase().includes('user') ||
                         key.toLowerCase().includes('session') ||
                         key.toLowerCase().includes('login');

    if (isAuthRelated || value.length > 50) {
      console.log(`  ${key}: ${value.substring(0, 50)}${value.length > 50 ? '...' : ''}`);
    }
  });

  // sessionStorage
  console.log('\n💭 sessionStorage:');
  const sessionStorageItems = Object.keys(sessionStorage);
  sessionStorageItems.forEach(key => {
    const value = sessionStorage.getItem(key);
    console.log(`  ${key}: ${value}`);
  });

  // Cookies
  console.log('\n🍪 Cookies:');
  const cookies = document.cookie.split(';').map(cookie => {
    const [name, value] = cookie.trim().split('=');
    return { name, value };
  });
  cookies.forEach(cookie => {
    console.log(`  ${cookie.name}: ${cookie.value}`);
  });

  // Check for window variables
  console.log('\n🪟 Window Variables:');
  const authVars = ['user', 'token', 'auth', 'session', 'accessToken', 'refreshToken'];
  authVars.forEach(varName => {
    if (window[varName] !== undefined) {
      console.log(`  ${varName}:`, window[varName]);
    }
  });
}

// 3. Check for React/Recoil state that might persist
function checkReactState() {
  console.log('\n⚛️  React State Check:');

  // Check if React DevTools is available
  if (window.__REACT_DEVTOOLS_GLOBAL_HOOK__) {
    console.log('  React DevTools detected - state may be preserved in React DevTools');
  }

  // Check for Recoil state (might be stored in memory)
  if (window.$recoil) {
    console.log('  Recoil state detected:', window.$recoil);
  }
}

// 4. Check for any iframes or embedded content
function checkIframes() {
  console.log('\n🪟 Iframe Check:');
  const iframes = document.querySelectorAll('iframe');
  if (iframes.length > 0) {
    console.log(`  Found ${iframes.length} iframes - they may have separate storage`);
  } else {
    console.log('  No iframes found');
  }
}

// 5. Check for Service Workers
function checkServiceWorkers() {
  console.log('\n🔧 Service Worker Check:');
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.getRegistrations().then(registrations => {
      if (registrations.length > 0) {
        console.log('  Service Workers found:');
        registrations.forEach(reg => {
          console.log(`    ${reg.scope}`);
        });
      } else {
        console.log('  No Service Workers found');
      }
    });
  } else {
    console.log('  Service Workers not supported');
  }
}

// 6. Check for IndexedDB
function checkIndexedDB() {
  console.log('\n🗄️  IndexedDB Check:');
  if ('indexedDB' in window) {
    indexedDB.databases().then(databases => {
      if (databases.length > 0) {
        console.log('  IndexedDB databases found:');
        databases.forEach(db => {
          console.log(`    ${db.name} (v${db.version})`);
        });
      } else {
        console.log('  No IndexedDB databases found');
      }
    });
  } else {
    console.log('  IndexedDB not supported');
  }
}

// 7. Check for Cache Storage
function checkCacheStorage() {
  console.log('\n💾 Cache Storage Check:');
  if ('caches' in window) {
    caches.keys().then(cacheNames => {
      if (cacheNames.length > 0) {
        console.log('  Cache entries found:');
        cacheNames.forEach(name => {
          console.log(`    ${name}`);
        });
      } else {
        console.log('  No cache entries found');
      }
    });
  } else {
    console.log('  Cache Storage not supported');
  }
}

// 8. Perform comprehensive cleanup
function comprehensiveCleanup() {
  console.log('\n🧹 Starting Comprehensive Cleanup...');

  // Clear localStorage
  localStorage.clear();
  console.log('  ✅ localStorage cleared');

  // Clear sessionStorage
  sessionStorage.clear();
  console.log('  ✅ sessionStorage cleared');

  // Clear cookies
  document.cookie.split(';').forEach(cookie => {
    const cookieName = cookie.split('=')[0]?.trim();
    if (cookieName) {
      document.cookie = `${cookieName}=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/; domain=localhost;`;
      document.cookie = `${cookieName}=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;`;
    }
  });
  console.log('  ✅ Cookies cleared');

  // Clear IndexedDB
  if ('indexedDB' in window) {
    indexedDB.databases().then(databases => {
      databases.forEach(db => {
        indexedDB.deleteDatabase(db.name);
        console.log(`  ✅ Deleted IndexedDB: ${db.name}`);
      });
    });
  }

  // Clear Cache Storage
  if ('caches' in window) {
    caches.keys().then(cacheNames => {
      cacheNames.forEach(name => {
        caches.delete(name);
        console.log(`  ✅ Deleted cache: ${name}`);
      });
    });
  }

  // Unregister Service Workers
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.getRegistrations().then(registrations => {
      registrations.forEach(registration => {
        registration.unregister();
        console.log(`  ✅ Unregistered Service Worker: ${registration.scope}`);
      });
    });
  }

  // Clear window variables
  const windowVars = ['user', 'token', 'auth', 'session', 'accessToken', 'refreshToken'];
  windowVars.forEach(varName => {
    if (window[varName] !== undefined) {
      delete window[varName];
      console.log(`  ✅ Cleared window variable: ${varName}`);
    }
  });

  console.log('  ✅ Comprehensive cleanup completed');

  // Force page reload
  setTimeout(() => {
    console.log('  🔄 Reloading page...');
    window.location.reload();
  }, 1000);
}

// 9. Test HTTP authentication headers
function testAuthHeaders() {
  console.log('\n🌐 Testing HTTP Authentication Headers...');

  // Try to make a request to see if authentication headers are being sent
  fetch('/api/user', {
    method: 'GET',
    credentials: 'include'
  })
  .then(response => {
    console.log('  Response status:', response.status);
    console.log('  Response headers:', [...response.headers.entries()]);
    return response.json();
  })
  .then(data => {
    console.log('  Response data:', data);
  })
  .catch(error => {
    console.log('  Request failed:', error);
  });
}

// 10. Check for browser extensions that might interfere
function checkBrowserExtensions() {
  console.log('\n🔌 Browser Extension Check:');

  // Check for common extension indicators
  const extensionIndicators = [
    'chrome://extensions',
    'moz-extension://',
    'safari-extension://',
    'ms-browser-extension://'
  ];

  let extensionFound = false;
  extensionIndicators.forEach(indicator => {
    if (document.documentElement.innerHTML.includes(indicator)) {
      console.log(`  ⚠️  Extension indicator found: ${indicator}`);
      extensionFound = true;
    }
  });

  if (!extensionFound) {
    console.log('  ✅ No obvious extension indicators found');
  }

  console.log('  📝 Manual check: Go to chrome://extensions/ and disable ALL extensions');
}

// 11. Check for any hidden forms or inputs
function checkHiddenElements() {
  console.log('\n👁️  Hidden Elements Check:');

  const hiddenInputs = document.querySelectorAll('input[type="hidden"]');
  if (hiddenInputs.length > 0) {
    console.log('  Hidden inputs found:');
    hiddenInputs.forEach(input => {
      console.log(`    ${input.name}: ${input.value}`);
    });
  }

  const hiddenForms = document.querySelectorAll('form[style*="display:none"], form.hidden');
  if (hiddenForms.length > 0) {
    console.log('  Hidden forms found - may contain authentication data');
  }
}

// 12. Check for any event listeners that might be restoring auth state
function checkEventListeners() {
  console.log('\n🎯 Event Listener Check:');

  // Check for common auth-related events
  const authEvents = ['storage', 'focus', 'blur', 'visibilitychange', 'online', 'offline'];

  authEvents.forEach(eventType => {
    const listeners = getEventListeners ? getEventListeners(window)[eventType] : undefined;
    if (listeners && listeners.length > 0) {
      console.log(`  ${eventType} event listeners found:`, listeners.length);
    }
  });
}

// Run all checks
function runAllChecks() {
  console.log('🚀 Running comprehensive authentication checks...\n');

  checkAllAuthData();
  checkReactState();
  checkIframes();
  checkServiceWorkers();
  checkIndexedDB();
  checkCacheStorage();
  checkHiddenElements();
  checkBrowserExtensions();

  // Delay some checks that require async operations
  setTimeout(() => {
    checkEventListeners();
    testAuthHeaders();

    console.log('\n✅ All checks completed!');
    console.log('\n🛠️  Available commands:');
    console.log('  comprehensiveCleanup() - Clean all storage and reload');
    console.log('  checkAllAuthData() - Check all authentication data');
    console.log('  testAuthHeaders() - Test HTTP authentication headers');

    // Make functions available globally
    window.authDebug = {
      comprehensiveCleanup,
      checkAllAuthData,
      testAuthHeaders,
      runAllChecks
    };

  }, 2000);
}

// Auto-run the checks
runAllChecks();

console.log('\n📝 Debug Instructions:');
console.log('1. Run this script while logged in');
console.log('2. Note all authentication data found');
console.log('3. Logout normally from the application');
console.log('4. Reload the page and run this script again');
console.log('5. Compare results - identify what persists');
console.log('6. If issues persist, run: comprehensiveCleanup()');
console.log('7. Test in private/incognito mode');
console.log('8. Disable all browser extensions and test again');