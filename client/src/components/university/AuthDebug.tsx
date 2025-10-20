import React, { useState, useEffect } from 'react';
import { Copy, Check, RefreshCw } from 'lucide-react';

/**
 * Authentication Debug Component for extension-labs Admin Panel
 * Helps diagnose and fix authentication issues
 */
export default function AuthDebug() {
  const [loginData, setLoginData] = useState({ email: 'manthantiwari@zohomail.in', password: 'admin123' });
  const [token, setToken] = useState<string>('');
  const [testResult, setTestResult] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  // Check existing token on component mount
  useEffect(() => {
    const existingToken = localStorage.getItem('token');
    if (existingToken) {
      setToken(existingToken);
    }
  }, []);

  const handleLogin = async () => {
    setLoading(true);
    setTestResult('');
    
    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(loginData)
      });

      const result = await response.json();

      if (result.token) {
        setToken(result.token);
        localStorage.setItem('token', result.token);
        setTestResult(`✅ Login successful! 
User: ${result.user.name} (${result.user.role})
Token stored in localStorage.`);
      } else {
        setTestResult(`❌ Login failed: ${result.message || 'No token received'}`);
      }
    } catch (error) {
      setTestResult(`❌ Login error: ${error.message}`);
    } finally {
      setLoading(false);
    }
  };

  const testExtensionLabsAPI = async () => {
    if (!token) {
      setTestResult('❌ No token available. Login first.');
      return;
    }

    setLoading(true);
    setTestResult('');

    try {
      // Test dashboard API
      const response = await fetch('/api/enterprise/admin/dashboard', {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });

      if (response.ok) {
        const data = await response.json();
        setTestResult(`✅ extension-labs API test successful!
Dashboard data: ${JSON.stringify(data.data?.overview, null, 2)}`);
      } else {
        setTestResult(`❌ extension-labs API test failed: ${response.status} ${response.statusText}`);
      }
    } catch (error) {
      setTestResult(`❌ API error: ${error.message}`);
    } finally {
      setLoading(false);
    }
  };

  const copyToken = () => {
    navigator.clipboard.writeText(token);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="max-w-4xl mx-auto p-6 space-y-6">
      <div className="bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-lg p-4">
        <h2 className="text-xl font-semibold text-yellow-800 dark:text-yellow-200 mb-4">
          🔧 extension-labs Admin Authentication Debug
        </h2>
        <p className="text-yellow-700 dark:text-yellow-300 mb-4">
          This debug page helps diagnose authentication issues with the extension-labs Admin Panel.
        </p>
      </div>

      {/* Login Section */}
      <div className="bg-surface-primary border border-border-light rounded-lg p-6">
        <h3 className="text-lg font-medium text-text-primary mb-4">1. Login Test</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
          <input
            type="email"
            placeholder="Email"
            value={loginData.email}
            onChange={(e) => setLoginData(prev => ({ ...prev, email: e.target.value }))}
            className="px-3 py-2 border border-border-light rounded-lg bg-surface-primary text-text-primary"
          />
          <input
            type="password"
            placeholder="Password"
            value={loginData.password}
            onChange={(e) => setLoginData(prev => ({ ...prev, password: e.target.value }))}
            className="px-3 py-2 border border-border-light rounded-lg bg-surface-primary text-text-primary"
          />
        </div>
        <button
          onClick={handleLogin}
          disabled={loading}
          className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
        >
          {loading && <RefreshCw className="h-4 w-4 animate-spin" />}
          Login & Get Token
        </button>
      </div>

      {/* Token Section */}
      {token && (
        <div className="bg-surface-primary border border-border-light rounded-lg p-6">
          <h3 className="text-lg font-medium text-text-primary mb-4">2. Authentication Token</h3>
          <div className="flex items-center gap-2 mb-4">
            <code className="flex-1 p-3 bg-surface-secondary rounded-lg text-sm text-text-primary font-mono break-all">
              {token}
            </code>
            <button
              onClick={copyToken}
              className="flex items-center gap-2 px-3 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700"
            >
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {copied ? 'Copied!' : 'Copy'}
            </button>
          </div>
          <button
            onClick={testExtensionLabsAPI}
            disabled={loading}
            className="flex items-center gap-2 px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 disabled:opacity-50"
          >
            {loading && <RefreshCw className="h-4 w-4 animate-spin" />}
            Test extension-labs API
          </button>
        </div>
      )}

      {/* Results Section */}
      {testResult && (
        <div className="bg-surface-primary border border-border-light rounded-lg p-6">
          <h3 className="text-lg font-medium text-text-primary mb-4">3. Test Results</h3>
          <pre className="p-4 bg-surface-secondary rounded-lg text-sm text-text-primary whitespace-pre-wrap">
            {testResult}
          </pre>
        </div>
      )}

      {/* Instructions */}
      <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg p-6">
        <h3 className="text-lg font-medium text-blue-800 dark:text-blue-200 mb-4">
          🚀 Quick Fix Instructions
        </h3>
        <ol className="list-decimal list-inside space-y-2 text-blue-700 dark:text-blue-300">
          <li>Click "Login & Get Token" above with your credentials</li>
          <li>Verify the token is stored in localStorage</li>
          <li>Click "Test extension-labs API" to verify backend access</li>
          <li>If successful, navigate to <a href="/d/extension-labs" className="underline">/d/extension-labs</a></li>
          <li>If still failing, check the browser console for errors</li>
        </ol>
      </div>
    </div>
  );
}