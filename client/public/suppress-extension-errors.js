// Suppress browser extension runtime errors
// These are common when browser extensions try to communicate with web pages
(function() {
  'use strict';

  // Override console.error to filter out extension-related errors
  const originalConsoleError = console.error;
  console.error = function(...args) {
    const message = args.join(' ');

    // Filter out common browser extension errors
    const extensionErrors = [
      'Could not establish connection. Receiving end does not exist',
      'runtime.lastError',
      'Extension context invalidated',
      'chrome-extension://',
      'moz-extension://',
      'The message port closed before a response was received'
    ];

    // Only suppress if it's an extension error
    const isExtensionError = extensionErrors.some(errorPattern =>
      message.includes(errorPattern)
    );

    if (!isExtensionError) {
      originalConsoleError.apply(console, args);
    }
  };

  // Handle unhandled promise rejections from extensions
  window.addEventListener('unhandledrejection', function(event) {
    const message = event.reason?.message || String(event.reason);

    if (message.includes('Could not establish connection') ||
        message.includes('runtime.lastError')) {
      event.preventDefault(); // Suppress the error
    }
  });

  console.log('Browser extension error suppression enabled');
})();