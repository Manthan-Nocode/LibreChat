// Comprehensive frontend testing script
// Run this in the browser console on the university dashboard page

console.log('🔍 Starting University Dashboard Frontend Analysis...');

// 1. Check if React is loaded
if (typeof React === 'undefined') {
    console.error('❌ React is not loaded');
} else {
    console.log('✅ React is loaded');
}

// 2. Check if React Router is loaded
if (typeof ReactRouterDOM === 'undefined') {
    console.error('❌ React Router DOM is not loaded');
} else {
    console.log('✅ React Router DOM is loaded');
}

// 3. Check current URL and routing
console.log('📍 Current URL:', window.location.href);
console.log('📄 Path:', window.location.pathname);

// 4. Check for authentication state
function checkAuthState() {
    console.log('🔐 Checking authentication state...');

    // Check localStorage for auth data
    const localStorageKeys = Object.keys(localStorage);
    const authKeys = localStorageKeys.filter(key =>
        key.toLowerCase().includes('auth') ||
        key.toLowerCase().includes('token') ||
        key.toLowerCase().includes('user')
    );

    console.log('📋 Authentication-related localStorage keys:', authKeys);

    // Check for JWT token
    const token = localStorage.getItem('token') ||
                  localStorage.getItem('authToken') ||
                  localStorage.getItem('accessToken');

    if (token) {
        console.log('✅ Authentication token found in localStorage');
        console.log('🔑 Token preview:', token.substring(0, 50) + '...');

        // Try to decode token
        try {
            const payload = JSON.parse(atob(token.split('.')[1]));
            console.log('📝 Token payload:', payload);
            console.log('👤 User ID:', payload.id);
            console.log('🎭 User Role:', payload.role);
            console.log('⏰ Expiration:', new Date(payload.exp * 1000).toLocaleString());
        } catch (e) {
            console.error('❌ Failed to decode token:', e);
        }
    } else {
        console.error('❌ No authentication token found in localStorage');
    }

    // Check sessionStorage
    const sessionStorageKeys = Object.keys(sessionStorage);
    console.log('📋 SessionStorage keys:', sessionStorageKeys);
}

// 5. Check for JavaScript errors
function checkForErrors() {
    console.log('🐛 Checking for JavaScript errors...');

    // Override console.error to catch errors
    const originalError = console.error;
    console.error = function(...args) {
        console.log('❌ JavaScript Error:', ...args);
        originalError.apply(console, args);
    };

    // Check for unhandled promise rejections
    window.addEventListener('unhandledrejection', function(event) {
        console.error('❌ Unhandled Promise Rejection:', event.reason);
    });

    // Check for uncaught errors
    window.addEventListener('error', function(event) {
        console.error('❌ Uncaught Error:', event.error);
    });
}

// 6. Check component mounting
function checkComponentMounting() {
    console.log('🔧 Checking component mounting...');

    // Wait for DOM to be ready
    setTimeout(() => {
        const rootElement = document.getElementById('root');
        if (rootElement) {
            console.log('✅ Root element found');
            console.log('📦 Root element content:', rootElement.innerHTML.substring(0, 200) + '...');
        } else {
            console.error('❌ Root element not found');
        }

        // Check for university-specific elements
        const universityElements = document.querySelectorAll('[class*="university"], [id*="university"]');
        console.log(`🎓 Found ${universityElements.length} university-related elements`);

        // Check for dashboard elements
        const dashboardElements = document.querySelectorAll('[class*="dashboard"], [id*="dashboard"]');
        console.log(`📊 Found ${dashboardElements.length} dashboard-related elements`);

        // Check for loading indicators
        const loadingElements = document.querySelectorAll('[class*="loading"], [class*="spinner"]');
        console.log(`⏳ Found ${loadingElements.length} loading indicators`);

        // Check for error messages
        const errorElements = document.querySelectorAll('[class*="error"], [class*="denied"]');
        console.log(`❌ Found ${errorElements.length} error elements`);

        // Log actual content
        console.log('📄 Page content:', document.body.innerHTML.substring(0, 500));

    }, 2000);
}

// 7. Test network requests
function testNetworkRequests() {
    console.log('🌐 Testing network requests...');

    // Test API endpoints
    const testEndpoints = [
        'http://localhost:3800/api/university/admin/test-simple',
        'http://localhost:3800/api/university/admin/dashboard',
        'http://localhost:3800/api/university/admin/verify-access'
    ];

    testEndpoints.forEach(endpoint => {
        fetch(endpoint, {
            method: 'GET',
            headers: {
                'Content-Type': 'application/json'
            }
        })
        .then(response => {
            console.log(`📡 ${endpoint}: ${response.status} ${response.statusText}`);
            return response.json();
        })
        .then(data => {
            console.log(`📋 ${endpoint} response:`, data);
        })
        .catch(error => {
            console.error(`❌ ${endpoint} failed:`, error);
        });
    });
}

// 8. Check routing behavior
function checkRouting() {
    console.log('🛣️ Checking routing behavior...');

    // Check if we can access React Router
    if (window.ReactRouterDOM) {
        console.log('✅ React Router is available');

        // Try to get current route info
        const location = window.location;
        console.log('📍 Current location:', location.pathname + location.search + location.hash);

        // Check for route parameters
        const pathParams = location.pathname.match(/\/d\/university\/(.*)/);
        if (pathParams) {
            console.log('🎯 University section:', pathParams[1]);
        }
    } else {
        console.error('❌ React Router not available');
    }
}

// 9. Check for specific university components
function checkUniversityComponents() {
    console.log('🎓 Checking for university components...');

    // Look for specific component indicators
    const componentIndicators = [
        'UniversityView',
        'OverviewView',
        'UsersView',
        'BudgetsView',
        'UniversitySidePanel'
    ];

    componentIndicators.forEach(component => {
        const elements = document.querySelectorAll(`[data-testid*="${component}"], [class*="${component.toLowerCase()}"]`);
        console.log(`🔍 ${component}: ${elements.length} elements found`);
    });
}

// 10. Generate comprehensive report
function generateReport() {
    console.log('📊 Generating comprehensive report...');

    const report = {
        timestamp: new Date().toISOString(),
        url: window.location.href,
        userAgent: navigator.userAgent,
        reactLoaded: typeof React !== 'undefined',
        reactRouterLoaded: typeof ReactRouterDOM !== 'undefined',
        localStorage: Object.keys(localStorage),
        sessionStorage: Object.keys(sessionStorage),
        bodyContent: document.body.innerHTML.substring(0, 1000),
        rootElement: !!document.getElementById('root'),
        universityElements: document.querySelectorAll('[class*="university"], [id*="university"]').length,
        dashboardElements: document.querySelectorAll('[class*="dashboard"], [id*="dashboard"]').length,
        errorElements: document.querySelectorAll('[class*="error"], [class*="denied"]').length,
        loadingElements: document.querySelectorAll('[class*="loading"], [class*="spinner"]').length
    };

    console.log('📋 Comprehensive Report:', report);

    // Check for specific issues
    if (report.errorElements > 0) {
        console.error('❌ Error elements found on page - possible authentication or loading issues');
    }

    if (report.loadingElements > 0) {
        console.log('⏳ Loading elements found - page might still be loading');
    }

    if (!report.rootElement) {
        console.error('❌ No root element found - React app not mounted');
    }

    if (!report.reactLoaded) {
        console.error('❌ React not loaded - application initialization failed');
    }

    if (report.universityElements === 0) {
        console.error('❌ No university elements found - component not rendering');
    }
}

// Run all tests
function runAllTests() {
    console.log('🚀 Running comprehensive frontend analysis...');

    checkAuthState();
    checkForErrors();
    checkComponentMounting();
    testNetworkRequests();
    checkRouting();
    checkUniversityComponents();

    // Generate final report after a delay
    setTimeout(generateReport, 3000);
}

// Start the analysis
runAllTests();

console.log('✅ University Dashboard Frontend Analysis Complete');
console.log('💡 Check the browser console for detailed results');