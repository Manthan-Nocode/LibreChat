import React, { useState, useEffect } from 'react';
import { useAuthContext } from '~/hooks/AuthContext';
import { useComprehensiveCleanup, useLogoutTransition } from '~/hooks/useComprehensiveCleanup';

interface EnhancedAuthWrapperProps {
  children: React.ReactNode;
}

const EnhancedAuthWrapper: React.FC<EnhancedAuthWrapperProps> = ({ children }) => {
  const { isAuthenticated, logout, error } = useAuthContext();
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [cleanupTriggered, setCleanupTriggered] = useState(false);

  // Use comprehensive cleanup utilities
  const { performCleanup } = useComprehensiveCleanup(isAuthenticated, () => {
    console.log('Authentication cleanup completed');
  });

  // Use logout transition to prevent screen glitches
  useLogoutTransition(isLoggingOut);

  // Enhanced logout function
  const enhancedLogout = async (redirect?: string) => {
    setIsLoggingOut(true);
    setCleanupTriggered(true);

    try {
      // Perform comprehensive cleanup before logout
      performCleanup();

      // Use the centralized logout manager for aggressive logout
      const useLogoutManager = (await import('~/hooks/useLogoutManager')).useLogoutManager;
      const { aggressiveLogout } = useLogoutManager();
      aggressiveLogout(redirect);
    } catch (error) {
      console.error('Error during enhanced logout:', error);
      // Fallback to basic logout
      logout(redirect);
    } finally {
      // Reset states after a delay
      setTimeout(() => {
        setIsLoggingOut(false);
        setCleanupTriggered(false);
      }, 500);
    }
  };

  // Effect to handle authentication state changes
  useEffect(() => {
    if (!isAuthenticated && cleanupTriggered) {
      // Additional cleanup when authentication is lost
      const timer = setTimeout(() => {
        // Clear any pending requests
        if (typeof window !== 'undefined' && 'AbortController' in window) {
          // This will be handled by the main application
        }
      }, 100);

      return () => clearTimeout(timer);
    }
  }, [isAuthenticated, cleanupTriggered]);

  // Effect to handle global error recovery
  useEffect(() => {
    const handleUnhandledRejection = (event: PromiseRejectionEvent) => {
      console.error('Unhandled promise rejection:', event.reason);
      // If it's an authentication error, trigger logout
      if (event.reason?.message?.includes('authentication') ||
          event.reason?.message?.includes('token') ||
          event.reason?.status === 401) {
        enhancedLogout('/login?session=expired');
      }
    };

    const handleGlobalError = (event: ErrorEvent) => {
      console.error('Global error:', event.error);
      // If it's an authentication error, trigger logout
      if (event.message?.includes('authentication') ||
          event.message?.includes('token') ||
          event.error?.message?.includes('Unauthorized')) {
        enhancedLogout('/login?session=expired');
      }
    };

    window.addEventListener('unhandledrejection', handleUnhandledRejection);
    window.addEventListener('error', handleGlobalError);

    return () => {
      window.removeEventListener('unhandledrejection', handleUnhandledRejection);
      window.removeEventListener('error', handleGlobalError);
    };
  }, []);

  // Provide enhanced logout function to children
  return (
    <div className={`auth-wrapper ${isLoggingOut ? 'logout-in-progress' : ''} ${cleanupTriggered ? 'cleanup-in-progress' : ''}`}>
      {React.cloneElement(children as React.ReactElement, {
        logout: enhancedLogout,
        isLoggingOut,
        isAuthenticated
      })}
    </div>
  );
};

export default EnhancedAuthWrapper;