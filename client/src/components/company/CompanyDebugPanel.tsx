import React, { useState } from 'react';
import { RefreshCw, Trash, CheckCircle } from 'lucide-react';
import { useAuthContext } from '~/hooks';

/**
 * Debug panel for extension-labs Admin - helps with cache and authentication issues
 */
export default function ExtensionLabsDebugPanel() {
  const { user, token, logout } = useAuthContext();
  const [debugInfo, setDebugInfo] = useState<string>('');
  const [isClearing, setIsClearing] = useState(false);

  const clearBrowserCache = async () => {
    setIsClearing(true);
    try {
      // Clear localStorage but preserve essential data
      const keysToPreserve = ['token', 'lastSelectedModel', 'theme'];
      const preservedData: {[key: string]: string | null} = {};
      
      keysToPreserve.forEach(key => {
        preservedData[key] = localStorage.getItem(key);
      });
      
      localStorage.clear();
      
      // Restore essential data
      Object.entries(preservedData).forEach(([key, value]) => {
        if (value) {
          localStorage.setItem(key, value);
        }
      });

      // Clear sessionStorage
      sessionStorage.clear();

      // Try to clear caches if available
      if ('caches' in window) {
        const cacheNames = await caches.keys();
        await Promise.all(
          cacheNames.map(cacheName => caches.delete(cacheName))
        );
      }

      setDebugInfo('✅ Browser cache cleared successfully');
      
      // Force page reload after a short delay
      setTimeout(() => {
        window.location.reload();
      }, 1000);
      
    } catch (error) {
      setDebugInfo(`❌ Cache clearing failed: ${error.message}`);
    } finally {
      setIsClearing(false);
    }
  };

  const forceLogoutAndLogin = () => {
    setDebugInfo('🔄 Forcing logout and redirect to login...');
    logout();
  };

  const testAPI = async () => {
    setDebugInfo('🔄 Testing API connectivity...');
    try {
      if (!token) {
        setDebugInfo('❌ No authentication token found');
        return;
      }

      const response = await fetch(`/api/enterprise/admin/dashboard?_test=${Date.now()}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Cache-Control': 'no-cache, no-store, must-revalidate'
        }
      });

      if (response.ok) {
        const data = await response.json();
        setDebugInfo(`✅ API Test Success: ${data.data?.overview?.totalUsers || 0} users found`);
      } else {
        setDebugInfo(`❌ API Test Failed: ${response.status} ${response.statusText}`);
      }
    } catch (error) {
      setDebugInfo(`❌ API Test Error: ${error.message}`);
    }
  };

  return (
    <div className="bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-lg p-4 m-4">
      <h3 className="text-lg font-semibold text-yellow-800 dark:text-yellow-200 mb-4">
        🔧 Debug Panel - extension-labs Admin Issues
      </h3>
      
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
        <button
          onClick={testAPI}
          className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
        >
          <CheckCircle className="h-4 w-4" />
          Test API
        </button>
        
        <button
          onClick={clearBrowserCache}
          disabled={isClearing}
          className="flex items-center gap-2 px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 disabled:opacity-50"
        >
          <Trash className="h-4 w-4" />
          {isClearing ? 'Clearing...' : 'Clear Cache'}
        </button>
        
        <button
          onClick={forceLogoutAndLogin}
          className="flex items-center gap-2 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700"
        >
          <RefreshCw className="h-4 w-4" />
          Force Re-login
        </button>
      </div>

      <div className="bg-gray-100 dark:bg-gray-800 rounded p-3 text-sm">
        <strong>Current Status:</strong><br/>
        User: {user?.name || 'Unknown'} ({user?.email || 'No email'})<br/>
        Role: {user?.role || 'No role'}<br/>
        Token: {token ? '✅ Present' : '❌ Missing'}<br/>
        {debugInfo && (
          <>
            <br/><strong>Debug Info:</strong><br/>
            {debugInfo}
          </>
        )}
      </div>
      
      <p className="text-xs text-yellow-700 dark:text-yellow-300 mt-2">
        Use this panel if extension-labs Admin features are not loading properly
      </p>
    </div>
  );
}