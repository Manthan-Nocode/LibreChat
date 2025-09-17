/**
 * Global error handling utilities for LibreChat
 * Handles common browser errors and extension conflicts
 */

// Suppress common browser extension errors that don't affect app functionality
const suppressBrowserExtensionErrors = () => {
  // Handle runtime.lastError from browser extensions
  const originalConsoleError = console.error;
  console.error = (...args) => {
    const message = args.join(' ');

    // Suppress known harmless errors
    const harmlessErrors = [
      'Could not establish connection. Receiving end does not exist',
      'runtime.lastError',
      'Extension context invalidated',
      'The message port closed before a response was received',
      'non-precached-url',
    ];

    const shouldSuppress = harmlessErrors.some(error =>
      message.includes(error)
    );

    if (!shouldSuppress) {
      originalConsoleError.apply(console, args);
    }
  };

  // Handle uncaught runtime errors
  window.addEventListener('error', (event) => {
    const message = event.message || '';

    if (message.includes('runtime.lastError') ||
        message.includes('Could not establish connection')) {
      event.preventDefault();
      return false;
    }
  });

  // Handle unhandled promise rejections
  window.addEventListener('unhandledrejection', (event) => {
    const message = event.reason?.message || String(event.reason || '');

    if (message.includes('runtime.lastError') ||
        message.includes('Could not establish connection') ||
        message.includes('non-precached-url')) {
      event.preventDefault();
      return false;
    }
  });
};

// Initialize error handling
export const initializeErrorHandling = () => {
  // Only suppress in production to avoid hiding real development errors
  if (process.env.NODE_ENV === 'production') {
    suppressBrowserExtensionErrors();
  }

  // Handle Service Worker errors gracefully
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('error', (event) => {
      console.warn('Service Worker error (non-critical):', event);
    });
  }
};

export default initializeErrorHandling;