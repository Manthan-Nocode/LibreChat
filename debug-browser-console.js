/**
 * Browser Console Debug Script
 * Copy and paste this into your browser console to debug authentication issues
 */

console.log('🔍 Starting Authentication Debug...');

// Check all storage types
function checkAllStorage() {
  console.log('\n📦 Storage Check:');

  // LocalStorage
  console.log('LocalStorage items:');
  Object.keys(localStorage).forEach(key => {
    console.log(`  - ${key}: ${localStorage.getItem(key)}`);
  });

  // SessionStorage
  console.log('SessionStorage items:');
  Object.keys(sessionStorage).forEach(key => {
    console.log(`  - ${key}: ${sessionStorage.getItem(key)}`);
  });

  // Cookies
  console.log('Cookies:');
  document.cookie.split(';').forEach(cookie => {
    console.log(`  - ${cookie.trim()}`);
  });

  // IndexedDB
  if ('indexedDB' in window) {
    indexedDB.databases().then(databases => {
      console.log('IndexedDB databases:');
      databases.forEach(db => {
        console.log(`  - ${db.name} (v${db.version})`);
      });
    });
  }

  // Cache Storage
  if ('caches' in window) {
    caches.keys().then(cacheNames => {
      console.log('Cache Storage:');
      cacheNames.forEach(name => {
        console.log(`  - ${name}`);
      });
    });
  }
}

// Clear all authentication data
function clearAllAuthData() {
  console.log('\n🧹 Clearing all authentication data...');

  // Clear localStorage
  Object.keys(localStorage).forEach(key => {
    if (key.toLowerCase().includes('token') ||
        key.toLowerCase().includes('auth') ||
        key.toLowerCase().includes('user') ||
        key.toLowerCase().includes('session')) {
      localStorage.removeItem(key);
      console.log(`Removed localStorage item: ${key}`);
    }
  });

  // Clear sessionStorage
  Object.keys(sessionStorage).forEach(key => {
    if (key.toLowerCase().includes('token') ||
        key.toLowerCase().includes('auth') ||
        key.toLowerCase().includes('user') ||
        key.toLowerCase().includes('session')) {
      sessionStorage.removeItem(key);
      console.log(`Removed sessionStorage item: ${key}`);
    }
  });

  // Clear cookies
  document.cookie.split(';').forEach(cookie => {
    const cookieName = cookie.split('=')[0]?.trim();
    if (cookieName && (
        cookieName.toLowerCase().includes('token') ||
        cookieName.toLowerCase().includes('auth') ||
        cookieName.toLowerCase().includes('session'))) {
      document.cookie = `${cookieName}=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/; domain=localhost;`;
      document.cookie = `${cookieName}=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;`;
      console.log(`Cleared cookie: ${cookieName}`);
    }
  });

  console.log('✅ Authentication data cleared');
}

// Force logout and reload
function forceLogout() {
  console.log('\n🚪 Forcing logout...');
  clearAllAuthData();
  console.log('Reloading page...');
  window.location.href = '/login';
}

// Test authentication state
function testAuthState() {
  console.log('\n🧪 Testing Authentication State:');

  // Check if we're on a protected page
  const currentPath = window.location.pathname;
  console.log(`Current path: ${currentPath}`);

  // Check for common auth indicators
  const authIndicators = {
    hasToken: !!localStorage.getItem('token'),
    hasUser: !!localStorage.getItem('user'),
    hasAuthCookies: document.cookie.includes('token') || document.cookie.includes('auth'),
    pathProtected: currentPath.startsWith('/c/') || currentPath.startsWith('/chat/')
  };

  console.log('Auth indicators:', authIndicators);

  if (authIndicators.pathProtected && !authIndicators.hasToken) {
    console.log('⚠️  On protected page without token - should redirect to login');
  } else if (authIndicators.hasToken && !authIndicators.pathProtected) {
    console.log('✅ Has token but not on protected page');
  }
}

// Export functions to global scope for easy access
window.checkAllStorage = checkAllStorage;
window.clearAllAuthData = clearAllAuthData;
window.forceLogout = forceLogout;
window.testAuthState = testAuthState;

// Run initial check
checkAllStorage();
testAuthState();

console.log('\n🛠️  Available commands:');
console.log('  checkAllStorage() - Check all browser storage');
console.log('  clearAllAuthData() - Clear all authentication data');
console.log('  forceLogout() - Force logout and reload');
console.log('  testAuthState() - Test current authentication state');

console.log('\n✅ Debug script loaded! Use the functions above to investigate.');