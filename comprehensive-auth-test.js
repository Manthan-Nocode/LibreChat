/**
 * Comprehensive Authentication Persistence Testing Script
 * This script thoroughly investigates all possible storage mechanisms
 * that could be causing authentication persistence issues
 */

console.log('🔍 Comprehensive Authentication Persistence Test');
console.log('================================================');

class AuthPersistenceTester {
  constructor() {
    this.results = {
      localStorage: {},
      sessionStorage: {},
      cookies: {},
      indexedDB: [],
      cacheStorage: [],
      serviceWorkers: [],
      windowVariables: {},
      frameStorage: [],
      otherStorage: []
    };
    this.suspiciousItems = [];
  }

  // Test 1: localStorage investigation
  testLocalStorage() {
    console.log('\n📦 Testing localStorage...');
    try {
      const keys = Object.keys(localStorage);
      console.log(`Found ${keys.length} items in localStorage`);

      const authRelatedKeys = keys.filter(key =>
        key.toLowerCase().includes('token') ||
        key.toLowerCase().includes('auth') ||
        key.toLowerCase().includes('user') ||
        key.toLowerCase().includes('session') ||
        key.toLowerCase().includes('login') ||
        key.toLowerCase().includes('refresh') ||
        key.toLowerCase().includes('jwt') ||
        key.toLowerCase().includes('bearer') ||
        key.toLowerCase().includes('credential')
      );

      if (authRelatedKeys.length > 0) {
        console.log('⚠️  Suspicious localStorage items found:');
        authRelatedKeys.forEach(key => {
          const value = localStorage.getItem(key);
          this.results.localStorage[key] = value;
          this.suspiciousItems.push({ type: 'localStorage', key, value });
          console.log(`  - ${key}: ${value}`);
        });
      } else {
        console.log('✅ No suspicious localStorage items found');
      }

      // Check for hidden/auth-related data in non-obvious keys
      const suspiciousValues = keys.filter(key => {
        const value = localStorage.getItem(key);
        return value && (
          value.includes('eyJ') || // JWT token prefix
          value.includes('Bearer') ||
          value.includes('token') ||
          value.length > 100 // long values might be tokens
        );
      });

      if (suspiciousValues.length > 0) {
        console.log('⚠️  Potentially suspicious values found:');
        suspiciousValues.forEach(key => {
          const value = localStorage.getItem(key);
          console.log(`  - ${key}: ${value.substring(0, 50)}${value.length > 50 ? '...' : ''}`);
        });
      }

    } catch (error) {
      console.error('❌ Error testing localStorage:', error);
    }
  }

  // Test 2: sessionStorage investigation
  testSessionStorage() {
    console.log('\n💭 Testing sessionStorage...');
    try {
      const keys = Object.keys(sessionStorage);
      console.log(`Found ${keys.length} items in sessionStorage`);

      const authRelatedKeys = keys.filter(key =>
        key.toLowerCase().includes('token') ||
        key.toLowerCase().includes('auth') ||
        key.toLowerCase().includes('user') ||
        key.toLowerCase().includes('session') ||
        key.toLowerCase().includes('login') ||
        key.toLowerCase().includes('refresh')
      );

      if (authRelatedKeys.length > 0) {
        console.log('⚠️  Suspicious sessionStorage items found:');
        authRelatedKeys.forEach(key => {
          const value = sessionStorage.getItem(key);
          this.results.sessionStorage[key] = value;
          this.suspiciousItems.push({ type: 'sessionStorage', key, value });
          console.log(`  - ${key}: ${value}`);
        });
      } else {
        console.log('✅ No suspicious sessionStorage items found');
      }
    } catch (error) {
      console.error('❌ Error testing sessionStorage:', error);
    }
  }

  // Test 3: Cookie investigation
  testCookies() {
    console.log('\n🍪 Testing cookies...');
    try {
      const cookies = document.cookie.split(';').map(cookie => {
        const [name, value] = cookie.trim().split('=');
        return { name, value };
      });

      console.log(`Found ${cookies.length} cookies`);

      const authRelatedCookies = cookies.filter(cookie =>
        cookie.name.toLowerCase().includes('token') ||
        cookie.name.toLowerCase().includes('auth') ||
        cookie.name.toLowerCase().includes('session') ||
        cookie.name.toLowerCase().includes('refresh') ||
        cookie.name.toLowerCase().includes('jwt') ||
        cookie.name.toLowerCase().includes('bearer') ||
        cookie.name.toLowerCase().includes('credential')
      );

      if (authRelatedCookies.length > 0) {
        console.log('⚠️  Suspicious cookies found:');
        authRelatedCookies.forEach(cookie => {
          this.results.cookies[cookie.name] = cookie.value;
          this.suspiciousItems.push({ type: 'cookie', key: cookie.name, value: cookie.value });
          console.log(`  - ${cookie.name}: ${cookie.value}`);
        });
      } else {
        console.log('✅ No suspicious cookies found');
      }

      // Check for HttpOnly cookies (not accessible via JavaScript)
      console.log('📝 Note: HttpOnly cookies are not visible to JavaScript');
      console.log('Check browser DevTools > Application > Cookies for HttpOnly cookies');

    } catch (error) {
      console.error('❌ Error testing cookies:', error);
    }
  }

  // Test 4: IndexedDB investigation
  testIndexedDB() {
    console.log('\n🗄️ Testing IndexedDB...');
    if (!('indexedDB' in window)) {
      console.log('✅ IndexedDB not available');
      return;
    }

    indexedDB.databases().then(databases => {
      console.log(`Found ${databases.length} IndexedDB databases`);

      const suspiciousDatabases = databases.filter(db =>
        db.name.toLowerCase().includes('auth') ||
        db.name.toLowerCase().includes('user') ||
        db.name.toLowerCase().includes('token') ||
        db.name.toLowerCase().includes('session') ||
        db.name.toLowerCase().includes('cache') ||
        db.name.toLowerCase().includes('firebase') ||
        db.name.toLowerCase().includes('local')
      );

      if (suspiciousDatabases.length > 0) {
        console.log('⚠️  Suspicious databases found:');
        suspiciousDatabases.forEach(db => {
          this.results.indexedDB.push(db.name);
          this.suspiciousItems.push({ type: 'indexedDB', key: db.name, value: `version ${db.version}` });
          console.log(`  - ${db.name} (version ${db.version})`);
        });
      } else {
        console.log('✅ No suspicious databases found');
      }

      // Try to inspect suspicious databases
      suspiciousDatabases.forEach(db => {
        this.inspectIndexedDB(db.name);
      });
    }).catch(error => {
      console.error('❌ Error accessing IndexedDB:', error);
    });
  }

  // Test 5: Cache Storage investigation
  testCacheStorage() {
    console.log('\n💾 Testing Cache Storage...');
    if (!('caches' in window)) {
      console.log('✅ Cache Storage not available');
      return;
    }

    caches.keys().then(cacheNames => {
      console.log(`Found ${cacheNames.length} cache entries`);

      const suspiciousCaches = cacheNames.filter(name =>
        name.toLowerCase().includes('auth') ||
        name.toLowerCase().includes('api') ||
        name.toLowerCase().includes('token') ||
        name.toLowerCase().includes('user') ||
        name.toLowerCase().includes('session')
      );

      if (suspiciousCaches.length > 0) {
        console.log('⚠️  Suspicious caches found:');
        suspiciousCaches.forEach(name => {
          this.results.cacheStorage.push(name);
          this.suspiciousItems.push({ type: 'cache', key: name, value: 'cache' });
          console.log(`  - ${name}`);
        });
      } else {
        console.log('✅ No suspicious caches found');
      }
    }).catch(error => {
      console.error('❌ Error accessing Cache Storage:', error);
    });
  }

  // Test 6: Service Worker investigation
  testServiceWorkers() {
    console.log('\n🔧 Testing Service Workers...');
    if (!('serviceWorker' in navigator)) {
      console.log('✅ Service Workers not available');
      return;
    }

    navigator.serviceWorker.getRegistrations().then(registrations => {
      console.log(`Found ${registrations.length} service worker registrations`);

      if (registrations.length > 0) {
        console.log('⚠️  Service Workers found (can intercept requests):');
        registrations.forEach(registration => {
          this.results.serviceWorkers.push({
            scope: registration.scope,
            active: !!registration.active,
            installing: !!registration.installing,
            waiting: !!registration.waiting
          });
          this.suspiciousItems.push({ type: 'serviceWorker', key: registration.scope, value: 'registered' });
          console.log(`  - ${registration.scope}`);
          console.log(`    Active: ${!!registration.active}`);
          console.log(`    Installing: ${!!registration.installing}`);
          console.log(`    Waiting: ${!!registration.waiting}`);
        });
      } else {
        console.log('✅ No Service Workers found');
      }
    }).catch(error => {
      console.error('❌ Error accessing Service Workers:', error);
    });
  }

  // Test 7: Window object investigation
  testWindowVariables() {
    console.log('\n🪟 Testing window object for auth data...');

    const suspiciousWindowVars = [
      'user', 'token', 'auth', 'session', 'accessToken', 'refreshToken',
      'idToken', 'jwt', 'bearer', 'currentUser', 'authToken', 'sessionToken'
    ];

    const foundVars = suspiciousWindowVars.filter(varName => window[varName] !== undefined);

    if (foundVars.length > 0) {
      console.log('⚠️  Suspicious window variables found:');
      foundVars.forEach(varName => {
        const value = window[varName];
        this.results.windowVariables[varName] = value;
        this.suspiciousItems.push({ type: 'window', key: varName, value });
        console.log(`  - ${varName}: ${value}`);
      });
    } else {
      console.log('✅ No suspicious window variables found');
    }
  }

  // Test 8: Frame storage investigation
  testFrameStorage() {
    console.log('\n🪟 Testing iframe/local frame storage...');

    // Check for iframes that might have their own storage
    const iframes = document.querySelectorAll('iframe');
    console.log(`Found ${iframes.length} iframes`);

    iframes.forEach((iframe, index) => {
      try {
        // Try to access iframe's localStorage (may be blocked by CORS)
        const iframeLocalStorage = iframe.contentWindow?.localStorage;
        if (iframeLocalStorage) {
          console.log(`⚠️  Accessible localStorage in iframe ${index}`);
          this.suspiciousItems.push({ type: 'iframe', key: `iframe-${index}-localStorage`, value: 'accessible' });
        }
      } catch (error) {
        // Expected due to CORS - this is normal
      }
    });
  }

  // Test 9: Other storage mechanisms
  testOtherStorage() {
    console.log('\n🔍 Testing other storage mechanisms...');

    // Check for WebSQL (deprecated but might exist)
    if ('openDatabase' in window) {
      console.log('⚠️  WebSQL is available (deprecated)');
      this.suspiciousItems.push({ type: 'storage', key: 'WebSQL', value: 'available' });
    }

    // Check for File System API
    if ('requestFileSystem' in window) {
      console.log('⚠️  File System API is available');
      this.suspiciousItems.push({ type: 'storage', key: 'FileSystemAPI', value: 'available' });
    }

    // Check for Web Locks API
    if ('locks' in navigator) {
      console.log('⚠️  Web Locks API is available');
      this.suspiciousItems.push({ type: 'storage', key: 'WebLocksAPI', value: 'available' });
    }
  }

  // Helper method to inspect IndexedDB database contents
  inspectIndexedDB(dbName) {
    try {
      const request = indexedDB.open(dbName);
      request.onsuccess = function(event) {
        const db = event.target.result;
        console.log(`📂 Inspecting database: ${dbName}`);

        const objectStoreNames = db.objectStoreNames;
        console.log(`  Object stores: ${Array.from(objectStoreNames).join(', ')}`);

        // Check each object store
        Array.from(objectStoreNames).forEach(storeName => {
          if (storeName.toLowerCase().includes('user') ||
              storeName.toLowerCase().includes('auth') ||
              storeName.toLowerCase().includes('token')) {
            console.log(`  ⚠️  Suspicious object store: ${storeName}`);
          }
        });

        db.close();
      };

      request.onerror = function() {
        console.log(`  ❌ Could not inspect database: ${dbName}`);
      };
    } catch (error) {
      console.error(`❌ Error inspecting database ${dbName}:`, error);
    }
  }

  // Run all tests
  runAllTests() {
    console.log('🚀 Starting comprehensive authentication persistence tests...\n');

    this.testLocalStorage();
    this.testSessionStorage();
    this.testCookies();
    this.testIndexedDB();
    this.testCacheStorage();
    this.testServiceWorkers();
    this.testWindowVariables();
    this.testFrameStorage();
    this.testOtherStorage();

    // Generate summary after a short delay to allow async operations
    setTimeout(() => {
      this.generateSummary();
    }, 2000);
  }

  // Generate comprehensive summary
  generateSummary() {
    console.log('\n📊 Test Results Summary');
    console.log('========================');

    console.log(`\n🔍 Total suspicious items found: ${this.suspiciousItems.length}`);

    if (this.suspiciousItems.length > 0) {
      console.log('\n⚠️  Detailed suspicious items:');
      this.suspiciousItems.forEach((item, index) => {
        console.log(`  ${index + 1}. [${item.type}] ${item.key}: ${item.value}`);
      });

      console.log('\n🛠️  Recommended actions:');
      console.log('1. Clear all browser data manually');
      console.log('2. Check browser DevTools for HttpOnly cookies');
      console.log('3. Unregister any suspicious Service Workers');
      console.log('4. Try in private/incognito mode');
      console.log('5. Disable browser extensions');
      console.log('6. Check if server-side sessions persist');
    } else {
      console.log('\n✅ No obvious authentication persistence found in browser storage');
      console.log('The issue might be:');
      console.log('- Server-side session persistence');
      console.log('- Browser extensions interfering');
      console.log('- Caching at network/router level');
      console.log('- Authentication state in application memory');
    }

    console.log('\n📝 Full test results saved to window.authTestResults');
    window.authTestResults = this.results;

    console.log('\n🧹 To test cleanup, run:');
    console.log('  window.authTest.cleanupAll()');

    // Add cleanup function to window
    window.authTest = {
      results: this.results,
      cleanupAll: () => this.cleanupAll(),
      retest: () => this.runAllTests()
    };
  }

  // Comprehensive cleanup function
  cleanupAll() {
    console.log('🧹 Starting comprehensive cleanup...');

    try {
      // Clear localStorage
      localStorage.clear();
      console.log('✅ localStorage cleared');

      // Clear sessionStorage
      sessionStorage.clear();
      console.log('✅ sessionStorage cleared');

      // Clear cookies
      document.cookie.split(';').forEach(cookie => {
        const cookieName = cookie.split('=')[0]?.trim();
        if (cookieName) {
          document.cookie = `${cookieName}=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/; domain=localhost;`;
          document.cookie = `${cookieName}=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;`;
        }
      });
      console.log('✅ Cookies cleared');

      // Clear IndexedDB
      if ('indexedDB' in window) {
        indexedDB.databases().then(databases => {
          databases.forEach(db => {
            indexedDB.deleteDatabase(db.name);
            console.log(`✅ Deleted IndexedDB: ${db.name}`);
          });
        });
      }

      // Clear Cache Storage
      if ('caches' in window) {
        caches.keys().then(cacheNames => {
          cacheNames.forEach(name => {
            caches.delete(name);
            console.log(`✅ Deleted cache: ${name}`);
          });
        });
      }

      // Unregister Service Workers
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.getRegistrations().then(registrations => {
          registrations.forEach(registration => {
            registration.unregister();
            console.log(`✅ Unregistered Service Worker: ${registration.scope}`);
          });
        });
      }

      // Clear window variables
      const windowVars = ['user', 'token', 'auth', 'session', 'accessToken', 'refreshToken'];
      windowVars.forEach(varName => {
        if (window[varName] !== undefined) {
          delete window[varName];
          console.log(`✅ Cleared window variable: ${varName}`);
        }
      });

      console.log('✅ Comprehensive cleanup completed');
      console.log('🔄 Reloading page in 2 seconds...');

      setTimeout(() => {
        window.location.reload();
      }, 2000);

    } catch (error) {
      console.error('❌ Error during cleanup:', error);
    }
  }
}

// Auto-run the tests
const tester = new AuthPersistenceTester();
tester.runAllTests();

console.log('\n🎯 Test Commands Available:');
console.log('  window.authTest.cleanupAll() - Clean all storage and reload');
console.log('  window.authTest.retest() - Re-run all tests');
console.log('  window.authTest.results - View detailed results');

console.log('\n⚡ Manual Testing Checklist:');
console.log('1. Run this script while logged in');
console.log('2. Note all suspicious items found');
console.log('3. Logout normally');
console.log('4. Re-run this script');
console.log('5. Compare results - items that persist are the problem');
console.log('6. Use cleanupAll() if issues persist');

console.log('\n🔧 If issues still persist after cleanup:');
console.log('- Try in private/incognito mode');
console.log('- Disable all browser extensions');
console.log('  - Go to chrome://extensions/ and disable all');
console.log('  - Test again with all extensions disabled');
console.log('- Check server-side session management');
console.log('- Check network/router level caching');