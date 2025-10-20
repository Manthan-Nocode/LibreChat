import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useExtensionLabsAuth } from '~/hooks/useUniversityAuth';
import { AlertTriangle, Shield, Users, LogIn } from 'lucide-react';

interface ExtensionLabsAuthWrapperProps {
  children: React.ReactNode;
  requireSuperAdmin?: boolean;
}

/**
 * Authentication wrapper for extension-labs Admin Panel
 * Ensures proper auth and role checking before showing admin content
 */
export default function ExtensionLabsAuthWrapper({ 
  children, 
  requireSuperAdmin = false 
}: ExtensionLabsAuthWrapperProps) {
  const navigate = useNavigate();
  const authState = useExtensionLabsAuth();

  if (authState.isLoading) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="text-center">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent mx-auto mb-4" />
          <p className="text-text-secondary">Checking authentication...</p>
        </div>
      </div>
    );
  }

  // Not authenticated at all
  if (!authState.isAuthenticated) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="max-w-md text-center p-6">
          <LogIn className="mx-auto h-16 w-16 text-yellow-500 mb-4" />
          <h2 className="text-xl font-semibold text-text-primary mb-2">
            Authentication Required
          </h2>
          <p className="text-text-secondary mb-6">
            Please login to the main Extension Labs application first to access the extension-labs Admin Panel.
          </p>
          <button
            onClick={() => navigate('/')}
            className="px-6 py-3 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors"
          >
            Go to Main Application
          </button>
        </div>
      </div>
    );
  }

  // Authenticated but insufficient permissions
  if (!authState.hasAdminAccess || (requireSuperAdmin && !authState.hasSuperAdminAccess)) {
    const requiredRole = requireSuperAdmin ? 'SUPER_ADMIN' : 'ADMIN';
    const currentRole = authState.user?.role || 'UNKNOWN';

    return (
      <div className="flex h-full items-center justify-center">
        <div className="max-w-md text-center p-6">
          <Shield className="mx-auto h-16 w-16 text-red-500 mb-4" />
          <h2 className="text-xl font-semibold text-text-primary mb-2">
            Access Denied
          </h2>
          <div className="text-text-secondary mb-6 space-y-2">
            <p>You don't have sufficient privileges to access this area.</p>
            <div className="bg-surface-secondary rounded-lg p-4 text-left">
              <p className="text-sm">
                <strong>Your Role:</strong> {currentRole}
              </p>
              <p className="text-sm">
                <strong>Required:</strong> {requiredRole} or higher
              </p>
              <p className="text-sm">
                <strong>User:</strong> {authState.user?.name} ({authState.user?.email})
              </p>
            </div>
          </div>
          <div className="flex gap-2 justify-center">
            <button
              onClick={() => navigate('/')}
              className="px-4 py-2 border border-border-light rounded-lg hover:bg-surface-hover transition-colors"
            >
              Back to Main App
            </button>
            <button
              onClick={() => window.location.reload()}
              className="px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors"
            >
              Refresh
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Show error if backend authentication failed
  if (authState.error) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="max-w-md text-center p-6">
          <AlertTriangle className="mx-auto h-16 w-16 text-red-500 mb-4" />
          <h2 className="text-xl font-semibold text-text-primary mb-2">
            Authentication Error
          </h2>
          <div className="text-text-secondary mb-6">
            <p className="mb-4">{authState.error}</p>
            <div className="bg-surface-secondary rounded-lg p-4 text-left text-sm">
              <p><strong>User:</strong> {authState.user?.name}</p>
              <p><strong>Role:</strong> {authState.user?.role}</p>
              <p><strong>Token:</strong> {authState.token ? 'Present' : 'Missing'}</p>
            </div>
          </div>
          <div className="flex gap-2 justify-center">
            <button
              onClick={() => window.location.reload()}
              className="px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors"
            >
              Retry
            </button>
            <button
              onClick={() => navigate('/')}
              className="px-4 py-2 border border-border-light rounded-lg hover:bg-surface-hover transition-colors"
            >
              Back to Main App
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Success - show admin content with user info header
  return (
    <div className="h-full">
      {/* Admin Status Header */}
      <div className="bg-green-50 dark:bg-green-900/20 border-b border-green-200 dark:border-green-800 px-4 py-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-green-700 dark:text-green-300">
            <Users className="h-4 w-4" />
            <span className="text-sm font-medium">
              extension-labs Admin: {authState.user?.name}
            </span>
            <span className="px-2 py-1 bg-green-100 dark:bg-green-800 text-green-800 dark:text-green-100 text-xs rounded-full">
              {authState.user?.role}
            </span>
          </div>
          <div className="text-xs text-green-600 dark:text-green-400">
            Admin Panel Active
          </div>
        </div>
      </div>
      
      {/* Admin Content */}
      <div className="h-[calc(100%-3rem)]">
        {children}
      </div>
    </div>
  );
}