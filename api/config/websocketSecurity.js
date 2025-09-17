/**
 * WebSocket Security Configuration
 * Centralized configuration for WebSocket security settings
 */

module.exports = {
  // Connection Security
  connection: {
    // Maximum connections per user
    maxConnectionsPerUser: parseInt(process.env.WS_MAX_CONNECTIONS_PER_USER) || 5,
    
    // Maximum total connections
    maxTotalConnections: parseInt(process.env.WS_MAX_TOTAL_CONNECTIONS) || 1000,
    
    // Connection timeout in milliseconds
    connectionTimeout: parseInt(process.env.WS_CONNECTION_TIMEOUT) || 30000,
    
    // Handshake timeout in milliseconds
    handshakeTimeout: parseInt(process.env.WS_HANDSHAKE_TIMEOUT) || 10000,
    
    // Ping interval in milliseconds
    pingInterval: parseInt(process.env.WS_PING_INTERVAL) || 25000,
    
    // Ping timeout in milliseconds
    pingTimeout: parseInt(process.env.WS_PING_TIMEOUT) || 60000,
    
    // Enable connection cleanup
    enableCleanup: process.env.WS_ENABLE_CLEANUP !== 'false',
    
    // Cleanup interval in milliseconds
    cleanupInterval: parseInt(process.env.WS_CLEANUP_INTERVAL) || 300000
  },

  // Authentication & Authorization
  auth: {
    // Require authentication for all connections
    requireAuth: process.env.WS_REQUIRE_AUTH !== 'false',
    
    // Authentication timeout in milliseconds
    authTimeout: parseInt(process.env.WS_AUTH_TIMEOUT) || 5000,
    
    // Token refresh interval in milliseconds
    tokenRefreshInterval: parseInt(process.env.WS_TOKEN_REFRESH_INTERVAL) || 3600000,
    
    // Allow anonymous connections for specific endpoints
    allowAnonymous: process.env.WS_ALLOW_ANONYMOUS === 'true',
    
    // Anonymous endpoints
    anonymousEndpoints: process.env.WS_ANONYMOUS_ENDPOINTS?.split(',') || ['health', 'status'],
    
    // Session validation
    validateSession: process.env.WS_VALIDATE_SESSION !== 'false',
    
    // IP binding for sessions
    bindSessionToIP: process.env.WS_BIND_SESSION_TO_IP !== 'false'
  },

  // Rate Limiting
  rateLimit: {
    // Enable rate limiting
    enabled: process.env.WS_RATE_LIMIT_ENABLED !== 'false',
    
    // Connection rate limiting
    connection: {
      windowMs: parseInt(process.env.WS_CONNECTION_RATE_WINDOW) || 60000,
      max: parseInt(process.env.WS_CONNECTION_RATE_MAX) || 10,
      skipSuccessfulRequests: process.env.WS_SKIP_SUCCESSFUL_REQUESTS !== 'false'
    },
    
    // Message rate limiting
    message: {
      windowMs: parseInt(process.env.WS_MESSAGE_RATE_WINDOW) || 60000,
      max: parseInt(process.env.WS_MESSAGE_RATE_MAX) || 100,
      skipSuccessfulRequests: process.env.WS_SKIP_SUCCESSFUL_REQUESTS !== 'false'
    },
    
    // Room operation rate limiting
    room: {
      windowMs: parseInt(process.env.WS_ROOM_RATE_WINDOW) || 60000,
      max: parseInt(process.env.WS_ROOM_RATE_MAX) || 50,
      skipSuccessfulRequests: process.env.WS_SKIP_SUCCESSFUL_REQUESTS !== 'false'
    },
    
    // Global rate limiting
    global: {
      windowMs: parseInt(process.env.WS_GLOBAL_RATE_WINDOW) || 60000,
      max: parseInt(process.env.WS_GLOBAL_RATE_MAX) || 1000
    }
  },

  // Message Security
  message: {
    // Maximum message size in bytes
    maxSize: parseInt(process.env.WS_MAX_MESSAGE_SIZE) || 1024 * 1024,
    
    // Maximum message length
    maxLength: parseInt(process.env.WS_MAX_MESSAGE_LENGTH) || 10000,
    
    // Enable message validation
    enableValidation: process.env.WS_ENABLE_VALIDATION !== 'false',
    
    // Enable message sanitization
    enableSanitization: process.env.WS_ENABLE_SANITIZATION !== 'false',
    
    // Allowed message types
    allowedTypes: process.env.WS_ALLOWED_TYPES?.split(',') || [
      'subscribe', 'unsubscribe', 'message', 'ping', 'pong',
      'budget:update', 'budget:alert', 'api-monitoring:update',
      'api-monitoring:error', 'security:event', 'system:health'
    ],
    
    // Blocked message patterns
    blockedPatterns: [
      /<script[^>]*>.*?<\/script>/gi, // XSS attempts
      /javascript:/gi, // JavaScript protocols
      /data:text\/html/gi, // Data URIs
      /vbscript:/gi, // VBScript protocols
      /on\w+\s*=/gi // Event handlers
    ],
    
    // Enable message compression
    enableCompression: process.env.WS_ENABLE_COMPRESSION !== 'false',
    
    // Compression threshold in bytes
    compressionThreshold: parseInt(process.env.WS_COMPRESSION_THRESHOLD) || 1024
  },

  // CORS & Origins
  cors: {
    // Enable CORS
    enabled: process.env.WS_CORS_ENABLED !== 'false',
    
    // Allowed origins
    origins: process.env.WS_ALLOWED_ORIGINS?.split(',') || [
      process.env.DOMAIN_CLIENT || "http://localhost:3090"
    ],
    
    // Allow credentials
    credentials: process.env.WS_CORS_CREDENTIALS !== 'false',
    
    // Allowed methods
    methods: process.env.WS_ALLOWED_METHODS?.split(',') || ['GET', 'POST'],
    
    // Allowed headers
    allowedHeaders: process.env.WS_ALLOWED_HEADERS?.split(',') || [
      'Content-Type', 'Authorization', 'X-Requested-With'
    ],
    
    // Exposed headers
    exposedHeaders: process.env.WS_EXPOSED_HEADERS?.split(',') || [
      'X-WebSocket-Accept', 'X-WebSocket-Version'
    ],
    
    // Max age for preflight requests
    maxAge: parseInt(process.env.WS_CORS_MAX_AGE) || 86400
  },

  // Room Security
  rooms: {
    // Enable room-based security
    enabled: process.env.WS_ROOM_SECURITY_ENABLED !== 'false',
    
    // Room name validation pattern
    namePattern: /^[a-zA-Z0-9:_\-\.]+$/,
    
    // Maximum room name length
    maxNameLength: parseInt(process.env.WS_MAX_ROOM_NAME_LENGTH) || 100,
    
    // Maximum rooms per user
    maxRoomsPerUser: parseInt(process.env.WS_MAX_ROOMS_PER_USER) || 50,
    
    // Room creation restrictions
    allowRoomCreation: process.env.WS_ALLOW_ROOM_CREATION !== 'false',
    
    // Room deletion restrictions
    allowRoomDeletion: process.env.WS_ALLOW_ROOM_DELETION !== 'false',
    
    // Room join restrictions
    allowRoomJoin: process.env.WS_ALLOW_ROOM_JOIN !== 'false',
    
    // Room leave restrictions
    allowRoomLeave: process.env.WS_ALLOW_ROOM_LEAVE !== 'false',
    
    // Private room prefix
    privateRoomPrefix: process.env.WS_PRIVATE_ROOM_PREFIX || 'private:',
    
    // Public room prefix
    publicRoomPrefix: process.env.WS_PUBLIC_ROOM_PREFIX || 'public:',
    
    // Admin room prefix
    adminRoomPrefix: process.env.WS_ADMIN_ROOM_PREFIX || 'admin:'
  },

  // Transport Security
  transports: {
    // Allowed transports
    allowed: process.env.WS_ALLOWED_TRANSPORTS?.split(',') || ['websocket', 'polling'],
    
    // Transport priority
    priority: process.env.WS_TRANSPORT_PRIORITY?.split(',') || ['websocket', 'polling'],
    
    // Enable WebSocket upgrade
    allowUpgrade: process.env.WS_ALLOW_UPGRADE !== 'false',
    
    // Upgrade timeout in milliseconds
    upgradeTimeout: parseInt(process.env.WS_UPGRADE_TIMEOUT) || 10000,
    
    // Force WebSocket transport
    forceWebSockets: process.env.WS_FORCE_WEBSOCKETS === 'true',
    
    // Enable HTTP long polling
    allowPolling: process.env.WS_ALLOW_POLLING !== 'false',
    
    // Polling duration in milliseconds
    pollingDuration: parseInt(process.env.WS_POLLING_DURATION) || 20000
  },

  // SSL/TLS Security
  ssl: {
    // Enable SSL/TLS
    enabled: process.env.WS_SSL_ENABLED === 'true',
    
    // SSL certificate path
    certPath: process.env.WS_SSL_CERT_PATH || '',
    
    // SSL key path
    keyPath: process.env.WS_SSL_KEY_PATH || '',
    
    // SSL CA chain path
    caPath: process.env.WS_SSL_CA_PATH || '',
    
    // SSL passphrase
    passphrase: process.env.WS_SSL_PASSPHRASE || '',
    
    // SSL protocols
    protocols: process.env.WS_SSL_PROTOCOLS?.split(',') || ['TLSv1.2', 'TLSv1.3'],
    
    // SSL ciphers
    ciphers: process.env.WS_SSL_CIPHERS || 'ECDHE-ECDSA-AES128-GCM-SHA256:ECDHE-RSA-AES128-GCM-SHA256',
    
    // Honor cipher order
    honorCipherOrder: process.env.WS_SSL_HONOR_CIPHER_ORDER !== 'false',
    
    // SSL rejection status codes
    rejectUnauthorized: process.env.WS_SSL_REJECT_UNAUTHORIZED !== 'false'
  },

  // Security Headers
  headers: {
    // Enable security headers
    enabled: process.env.WS_SECURITY_HEADERS_ENABLED !== 'false',
    
    // Content Security Policy - DISABLED to prevent browser errors
    contentSecurityPolicy: process.env.WS_CSP || null,
    
    // X-Content-Type-Options
    xContentTypeOptions: process.env.WS_X_CONTENT_TYPE_OPTIONS || 'nosniff',
    
    // X-Frame-Options
    xFrameOptions: process.env.WS_X_FRAME_OPTIONS || 'DENY',
    
    // X-XSS-Protection
    xXSSProtection: process.env.WS_X_XSS_PROTECTION || '1; mode=block',
    
    // Strict-Transport-Security
    strictTransportSecurity: process.env.WS_STS || 'max-age=31536000; includeSubDomains',
    
    // Referrer Policy
    referrerPolicy: process.env.WS_REFERRER_POLICY || 'strict-origin-when-cross-origin',
    
    // Permissions Policy
    permissionsPolicy: process.env.WS_PERMISSIONS_POLICY || 'camera=(), microphone=(), geolocation=()'
  },

  // Monitoring & Logging
  monitoring: {
    // Enable monitoring
    enabled: process.env.WS_MONITORING_ENABLED !== 'false',
    
    // Enable connection logging
    logConnections: process.env.WS_LOG_CONNECTIONS !== 'false',
    
    // Enable message logging
    logMessages: process.env.WS_LOG_MESSAGES === 'true',
    
    // Enable error logging
    logErrors: process.env.WS_LOG_ERRORS !== 'false',
    
    // Enable security event logging
    logSecurityEvents: process.env.WS_LOG_SECURITY_EVENTS !== 'false',
    
    // Log level
    logLevel: process.env.WS_LOG_LEVEL || 'info',
    
    // Enable metrics collection
    enableMetrics: process.env.WS_ENABLE_METRICS !== 'false',
    
    // Metrics collection interval in milliseconds
    metricsInterval: parseInt(process.env.WS_METRICS_INTERVAL) || 60000,
    
    // Enable performance monitoring
    enablePerformanceMonitoring: process.env.WS_ENABLE_PERFORMANCE_MONITORING !== 'false',
    
    // Enable security monitoring
    enableSecurityMonitoring: process.env.WS_ENABLE_SECURITY_MONITORING !== 'false'
  },

  // Threat Detection
  threatDetection: {
    // Enable threat detection
    enabled: process.env.WS_THREAT_DETECTION_ENABLED !== 'false',
    
    // Suspicious activity threshold
    suspiciousActivityThreshold: parseInt(process.env.WS_SUSPICIOUS_ACTIVITY_THRESHOLD) || 10,
    
    // Enable DDoS protection
    enableDDoSProtection: process.env.WS_ENABLE_DDOS_PROTECTION !== 'false',
    
    // Enable brute force protection
    enableBruteForceProtection: process.env.WS_ENABLE_BRUTE_FORCE_PROTECTION !== 'false',
    
    // Enable XSS protection
    enableXSSProtection: process.env.WS_ENABLE_XSS_PROTECTION !== 'false',
    
    // Enable SQL injection protection
    enableSQLInjectionProtection: process.env.WS_ENABLE_SQL_INJECTION_PROTECTION !== 'false',
    
    // Enable CSRF protection
    enableCSRFProtection: process.env.WS_ENABLE_CSRF_PROTECTION !== 'false',
    
    // Blacklist duration in milliseconds
    blacklistDuration: parseInt(process.env.WS_BLACKLIST_DURATION) || 3600000,
    
    // Whitelist duration in milliseconds
    whitelistDuration: parseInt(process.env.WS_WHITELIST_DURATION) || 86400000
  },

  // Data Privacy
  privacy: {
    // Enable data privacy
    enabled: process.env.WS_PRIVACY_ENABLED !== 'false',
    
    // Mask sensitive data in logs
    maskSensitiveData: process.env.WS_MASK_SENSITIVE_DATA !== 'false',
    
    // Sensitive data patterns
    sensitivePatterns: [
      /password/i,
      /token/i,
      /secret/i,
      /key/i,
      /credit.*card/i,
      /ssn/i,
      /social.*security/i
    ],
    
    // Enable data anonymization
    enableAnonymization: process.env.WS_ENABLE_ANONYMIZATION !== 'false',
    
    // Data retention period in milliseconds
    dataRetentionPeriod: parseInt(process.env.WS_DATA_RETENTION_PERIOD) || 86400000,
    
    // Enable data encryption
    enableEncryption: process.env.WS_ENABLE_ENCRYPTION !== 'false',
    
    // Encryption algorithm
    encryptionAlgorithm: process.env.WS_ENCRYPTION_ALGORITHM || 'aes-256-gcm'
  },

  // Development & Debugging
  development: {
    // Enable development mode
    enabled: process.env.NODE_ENV === 'development',
    
    // Enable debug logging
    enableDebugLogging: process.env.WS_ENABLE_DEBUG_LOGGING === 'true',
    
    // Enable verbose logging
    enableVerboseLogging: process.env.WS_ENABLE_VERBOSE_LOGGING === 'true',
    
    // Enable connection debugging
    enableConnectionDebugging: process.env.WS_ENABLE_CONNECTION_DEBUGGING === 'true',
    
    // Enable message debugging
    enableMessageDebugging: process.env.WS_ENABLE_MESSAGE_DEBUGGING === 'true',
    
    // Enable security debugging
    enableSecurityDebugging: process.env.WS_ENABLE_SECURITY_DEBUGGING === 'true',
    
    // Debug log level
    debugLogLevel: process.env.WS_DEBUG_LOG_LEVEL || 'debug',
    
    // Enable test mode
    testMode: process.env.WS_TEST_MODE === 'true',
    
    // Enable mock data
    enableMockData: process.env.WS_ENABLE_MOCK_DATA === 'true'
  }
};