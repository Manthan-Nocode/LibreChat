const helmet = require('helmet');

/**
 * Security Headers Middleware
 * Implements comprehensive security headers for protection against common web vulnerabilities
 */
class SecurityHeadersMiddleware {
  constructor() {
    // Using Helmet for CSP instead of manual configuration
  }


  /**
   * Create security headers middleware
   */
  createMiddleware() {
    const middleware = [];

    // Basic security headers using Helmet with proper CSP
    const isDev = process.env.NODE_ENV === 'development';
    middleware.push(helmet({
      contentSecurityPolicy: {
        directives: {
          'default-src': ["'self'"],
          'style-src': ["'self'", "'unsafe-inline'"],
          'script-src': ["'self'", "'unsafe-inline'", "'unsafe-eval'"],
          'img-src': ["'self'", "data:", "https:"],
          'font-src': ["'self'", "data:"],
          'connect-src': ["'self'", "ws:", "wss:", "http://localhost:*", "ws://localhost:*"],
          'media-src': ["'self'"],
          'object-src': ["'none'"],
          'child-src': ["'self'"],
          'worker-src': ["'self'"],
          'frame-src': ["'self'"],
          'form-action': ["'self'"],
          'frame-ancestors': isDev ? ["'self'"] : ["'none'"]
        }
      },
      frameguard: {
        action: 'sameorigin'
      }
    }));

    // Custom security headers
    middleware.push((req, res, next) => {
      const devMode = process.env.NODE_ENV === 'development';

      // Strict Transport Security (HSTS)
      res.setHeader(
        'Strict-Transport-Security',
        'max-age=31536000; includeSubDomains; preload'
      );

      // X-Content-Type-Options (Helmet already handles this, but keeping for explicit control)
      res.setHeader('X-Content-Type-Options', 'nosniff');

      // X-XSS-Protection
      res.setHeader('X-XSS-Protection', '1; mode=block');

      // Referrer Policy
      res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

      // Permissions Policy
      res.setHeader(
        'Permissions-Policy',
        'camera=(), microphone=(), geolocation=(), payment=(), usb=(), accelerometer=(), gyroscope=()'
      );

      // Remove sensitive headers
      res.removeHeader('X-Powered-By');
      res.removeHeader('Server');

      // Cache control for sensitive routes
      if (req.path.startsWith('/api/') || req.path.includes('/auth/')) {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
        res.setHeader('Pragma', 'no-cache');
        res.setHeader('Expires', '0');
      }

      next();
    });

    return middleware;
  }

}

module.exports = new SecurityHeadersMiddleware();