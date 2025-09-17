import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthContext } from './AuthContext';

/**
 * Centralized logout manager that handles all cleanup operations
 * This replaces multiple logout implementations across the app
 */
export const useLogoutManager = () => {
  const { logout: authLogout } = useAuthContext();
  const navigate = useNavigate();

  // Standardized redirect function
  const handleRedirect = useCallback((redirectPath: string) => {
    // Standardized navigation - prefer React Router for internal routes
    if (redirectPath.startsWith('http://') || redirectPath.startsWith('https://')) {
      // External redirect - use window.location
      window.location.href = redirectPath;
    } else {
      // Internal redirect - use React Router
      navigate(redirectPath, { replace: true });
    }
  }, [navigate]);

  const performLogout = useCallback(
    (options: {
      redirect?: string;
      aggressive?: boolean;
      reason?: string;
    } = {}) => {
      const { redirect = '/login', aggressive = false, reason = 'user_initiated' } = options;

      console.log(`🚪 Logout initiated - Reason: ${reason}, Aggressive: ${aggressive}`);

      if (aggressive) {
        // Aggressive logout: Clear all browser data
        try {
          // Clear localStorage
          localStorage.clear();

          // Clear sessionStorage
          sessionStorage.clear();

          // Clear all cookies
          document.cookie.split(';').forEach(cookie => {
            const cookieName = cookie.split('=')[0]?.trim();
            if (cookieName) {
              document.cookie = `${cookieName}=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/; domain=localhost;`;
              document.cookie = `${cookieName}=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;`;
            }
          });

          // Clear IndexedDB
          if ('indexedDB' in window) {
            indexedDB.databases().then(databases => {
              databases.forEach(db => {
                try {
                  indexedDB.deleteDatabase(db.name);
                } catch (error) {
                  console.warn(`Failed to delete IndexedDB database ${db.name}:`, error);
                }
              });
            });
          }

          // Clear Cache Storage
          if ('caches' in window) {
            caches.keys().then(cacheNames => {
              cacheNames.forEach(cacheName => {
                caches.delete(cacheName);
              });
            });
          }

          // Unregister Service Workers
          if ('serviceWorker' in navigator) {
            navigator.serviceWorker.getRegistrations().then(registrations => {
              registrations.forEach(registration => {
                registration.unregister();
              });
            });
          }

          console.log('✅ Aggressive logout cleanup completed');
        } catch (error) {
          console.error('Error during aggressive logout cleanup:', error);
        }
      }

      // Call the standard logout process
      authLogout(redirect);
    },
    [authLogout]
  );

  const logoutAndRedirect = useCallback(
    (redirectPath: string = '/login') => {
      performLogout({ redirect: redirectPath });
    },
    [performLogout]
  );

  const aggressiveLogout = useCallback(
    (redirectPath: string = '/login') => {
      performLogout({ redirect: redirectPath, aggressive: true, reason: 'aggressive_cleanup' });
    },
    [performLogout]
  );

  const sessionExpiredLogout = useCallback(() => {
    performLogout({ redirect: '/login?reason=session_expired', reason: 'session_expired' });
  }, [performLogout]);

  const unauthorizedLogout = useCallback(() => {
    performLogout({ redirect: '/login?reason=unauthorized', reason: 'unauthorized' });
  }, [performLogout]);

  return {
    logout: performLogout,
    logoutAndRedirect,
    aggressiveLogout,
    sessionExpiredLogout,
    unauthorizedLogout,
  };
};

export default useLogoutManager;