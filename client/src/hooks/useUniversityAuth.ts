import { useState, useEffect } from 'react';
import { useAuthContext } from './AuthContext';
import { SystemRoles } from 'librechat-data-provider';

interface ExtensionLabsAuthState {
  isLoading: boolean;
  isAuthenticated: boolean;
  hasAdminAccess: boolean;
  hasSuperAdminAccess: boolean;
  user: any;
  token: string | null;
  error: string | null;
}

/**
 * Custom hook for extension-labs Admin Panel authentication
 * Integrates with LibreChat's main authentication system
 */
export const useExtensionLabsAuth = (): ExtensionLabsAuthState => {
  const auth = useAuthContext();
  const [authState, setAuthState] = useState<ExtensionLabsAuthState>({
    isLoading: true,
    isAuthenticated: false,
    hasAdminAccess: false,
    hasSuperAdminAccess: false,
    user: null,
    token: null,
    error: null,
  });

  useEffect(() => {
    const checkAuth = async () => {
      try {
        setAuthState(prev => ({ ...prev, isLoading: true, error: null }));

        // Check if user is authenticated in main app
        if (!auth.isAuthenticated || !auth.user || !auth.token) {
          setAuthState({
            isLoading: false,
            isAuthenticated: false,
            hasAdminAccess: false,
            hasSuperAdminAccess: false,
            user: null,
            token: null,
            error: 'Not authenticated. Please login to the main application first.',
          });
          return;
        }

        // Check if user has admin privileges
        const userRole = auth.user.role;
        const hasAdminAccess = userRole === SystemRoles.ADMIN || 
                               userRole === SystemRoles.SUPER_ADMIN;
        const hasSuperAdminAccess = userRole === SystemRoles.SUPER_ADMIN;

        if (!hasAdminAccess) {
          setAuthState({
            isLoading: false,
            isAuthenticated: true,
            hasAdminAccess: false,
            hasSuperAdminAccess: false,
            user: auth.user,
            token: auth.token,
            error: `Access denied. Role '${userRole}' does not have admin privileges. Required: ADMIN or SUPER_ADMIN.`,
          });
          return;
        }

        // Verify token with backend (with cache busting)
        try {
          const response = await fetch(`/api/enterprise/admin/dashboard?_t=${Date.now()}`, {
            headers: {
              'Authorization': `Bearer ${auth.token}`,
              'Content-Type': 'application/json',
              'Cache-Control': 'no-cache, no-store, must-revalidate',
              'Pragma': 'no-cache',
              'Expires': '0'
            }
          });

          if (!response.ok) {
            throw new Error(`Backend authentication failed: ${response.status}`);
          }

          // Success - user is authenticated and has admin access
          setAuthState({
            isLoading: false,
            isAuthenticated: true,
            hasAdminAccess: true,
            hasSuperAdminAccess,
            user: auth.user,
            token: auth.token,
            error: null,
          });

        } catch (backendError) {
          setAuthState({
            isLoading: false,
            isAuthenticated: true,
            hasAdminAccess: false,
            hasSuperAdminAccess: false,
            user: auth.user,
            token: auth.token,
            error: `Backend authentication failed: ${backendError.message}`,
          });
        }

      } catch (error) {
        setAuthState({
          isLoading: false,
          isAuthenticated: false,
          hasAdminAccess: false,
          hasSuperAdminAccess: false,
          user: null,
          token: null,
          error: `Authentication error: ${error.message}`,
        });
      }
    };

    checkAuth();
  }, [auth.isAuthenticated, auth.user, auth.token]);

  return authState;
};

/**
 * Authenticated fetch helper for extension-labs admin API calls
 */
export const useExtensionLabsAPI = () => {
  const authState = useExtensionLabsAuth();

  const apiCall = async (endpoint: string, options: RequestInit = {}) => {
    if (!authState.isAuthenticated || !authState.token) {
      throw new Error('Not authenticated');
    }

    if (!authState.hasAdminAccess) {
      throw new Error('Insufficient permissions');
    }

    // Add cache busting to endpoint
    const separator = endpoint.includes('?') ? '&' : '?';
    const cacheBustedEndpoint = `${endpoint}${separator}_t=${Date.now()}`;

    const response = await fetch(cacheBustedEndpoint, {
      ...options,
      headers: {
        'Authorization': `Bearer ${authState.token}`,
        'Content-Type': 'application/json',
        'Cache-Control': 'no-cache, no-store, must-revalidate',
        'Pragma': 'no-cache',
        'Expires': '0',
        ...options.headers,
      },
    });

    if (!response.ok) {
      if (response.status === 401) {
        throw new Error('Authentication expired. Please refresh the page.');
      } else if (response.status === 403) {
        throw new Error('Access denied. Insufficient permissions.');
      } else {
        throw new Error(`API error: ${response.status} ${response.statusText}`);
      }
    }

    return response.json();
  };

  return {
    apiCall,
    isReady: authState.isAuthenticated && authState.hasAdminAccess,
    authState,
  };
};