/**
 * Comprehensive cleanup utility for authentication and screen glitches
 * This ensures proper cleanup of event listeners, timers, and state during logout
 */

import { useEffect, useRef } from 'react';

export const useComprehensiveCleanup = (isAuthenticated: boolean, onCleanup: () => void) => {
  const cleanupRef = useRef<(() => void)[]>([]);
  const timerRef = useRef<NodeJS.Timeout[]>([]);

  // Register cleanup functions
  const registerCleanup = (cleanupFn: () => void) => {
    cleanupRef.current.push(cleanupFn);
  };

  // Register timers for cleanup
  const registerTimer = (timer: NodeJS.Timeout) => {
    timerRef.current.push(timer);
  };

  // Comprehensive cleanup function
  const performCleanup = () => {
    // Clear all registered timers
    timerRef.current.forEach(timer => {
      if (timer) {
        clearTimeout(timer);
        clearInterval(timer);
      }
    });
    timerRef.current = [];

    // Execute all cleanup functions
    cleanupRef.current.forEach(cleanupFn => {
      try {
        cleanupFn();
      } catch (error) {
        console.error('Error during cleanup:', error);
      }
    });
    cleanupRef.current = [];

    // Clear browser storage
    try {
      // Clear localStorage items that might cause issues
      const keysToRemove = ['token', 'user', 'conversationState', 'uiState'];
      keysToRemove.forEach(key => {
        localStorage.removeItem(key);
        sessionStorage.removeItem(key);
      });
    } catch (error) {
      console.error('Error clearing storage:', error);
    }

    // Clear any remaining event listeners
    if (typeof window !== 'undefined') {
      // Remove common event listeners that might cause issues
      window.removeEventListener('beforeunload', onCleanup);
      window.removeEventListener('popstate', onCleanup);
      window.removeEventListener('resize', onCleanup);
    }

    // Call the provided cleanup function
    onCleanup();
  };

  // Perform cleanup when authentication state changes
  useEffect(() => {
    if (!isAuthenticated) {
      performCleanup();
    }

    return () => {
      if (!isAuthenticated) {
        performCleanup();
      }
    };
  }, [isAuthenticated]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      performCleanup();
    };
  }, []);

  return {
    registerCleanup,
    registerTimer,
    performCleanup
  };
};

// Hook to prevent screen glitches during logout
export const useLogoutTransition = (isLoggingOut: boolean) => {
  useEffect(() => {
    if (isLoggingOut) {
      // Prevent screen glitches by adding a transition class
      document.body.classList.add('logout-transition');

      // Force a reflow to ensure the class is applied
      document.body.offsetHeight;

      // Remove the class after transition
      const timer = setTimeout(() => {
        document.body.classList.remove('logout-transition');
      }, 300);

      return () => clearTimeout(timer);
    }
  }, [isLoggingOut]);
};

// Hook to manage event listeners properly
export const useSafeEventListener = (
  event: string,
  handler: EventListener,
  deps: any[] = []
) => {
  useEffect(() => {
    if (typeof window === 'undefined') return;

    window.addEventListener(event, handler);

    return () => {
      window.removeEventListener(event, handler);
    };
  }, deps);
};