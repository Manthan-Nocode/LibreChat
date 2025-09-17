const APITrackingService = require('~/services/APITrackingService');
const { logger } = require('@librechat/data-schemas');
const { notifyAPIUsage } = require('../websockets/apiMonitor');

/**
 * Universal API tracking middleware that captures all API calls
 */
const apiTrackingMiddleware = (req, res, next) => {
  // Skip tracking for certain endpoints to avoid noise
  const skipEndpoints = [
    '/api/config',
    '/api/models',
    '/api/endpoints',
    '/health',
    '/favicon.ico',
    '/static'
  ];

  const shouldSkip = skipEndpoints.some(endpoint => req.path.startsWith(endpoint)) ||
                    req.path.includes('assets') ||
                    req.path.includes('static') ||
                    req.method === 'OPTIONS';

  if (shouldSkip) {
    return next();
  }

  const startTime = Date.now();
  const requestId = APITrackingService.generateRequestId();
  const originalUrl = req.originalUrl || req.url;

  // Store tracking data in request for later use
  req.trackingData = {
    requestId,
    startTime,
    userId: req.user?.id,
    sessionId: req.session?.id || req.headers['x-session-id'],
    endpoint: originalUrl,
    method: req.method,
    userAgent: req.headers['user-agent'],
    ipAddress: req.ip || req.connection.remoteAddress || req.socket.remoteAddress,
    requestSize: req.headers['content-length'] ? parseInt(req.headers['content-length']) : 0
  };

  // Capture response size
  let responseSize = 0;
  const originalSend = res.send;
  const originalJson = res.json;
  const originalEnd = res.end;

  res.send = function(data) {
    if (data) {
      responseSize = Buffer.isBuffer(data) ? data.length : Buffer.byteLength(data.toString());
    }
    return originalSend.call(this, data);
  };

  res.json = function(data) {
    if (data) {
      responseSize = Buffer.byteLength(JSON.stringify(data));
    }
    return originalJson.call(this, data);
  };

  res.end = function(chunk, encoding) {
    const responseTime = Date.now() - startTime;
    
    if (chunk && !responseSize) {
      responseSize = Buffer.isBuffer(chunk) ? chunk.length : Buffer.byteLength(chunk.toString());
    }

    // Log API usage asynchronously to avoid blocking the response
    setImmediate(async () => {
      try {
        const usageData = {
          ...req.trackingData,
          responseTime,
          statusCode: res.statusCode,
          success: res.statusCode < 400,
          errorMessage: res.statusCode >= 400 ? `HTTP ${res.statusCode}` : null,
          responseSize,
          // Extract any additional metadata from request/response
          tokensUsed: req.tokensUsed || { input: 0, output: 0, total: 0 },
          model: req.model || req.body?.model,
          fileMetadata: req.fileMetadata,
          searchMetadata: req.searchMetadata,
          speechMetadata: req.speechMetadata,
          mcpMetadata: req.mcpMetadata
        };

        // Log to database
        await APITrackingService.logAPIUsage(usageData);
        
        // Notify WebSocket clients for real-time monitoring
        notifyAPIUsage(usageData);
        
      } catch (error) {
        logger.error('[ApiTrackingMiddleware] Error logging API usage:', error);
      }
    });

    return originalEnd.call(this, chunk, encoding);
  };

  next();
};

/**
 * Middleware to add token usage information to requests
 * Should be called after token counting is done
 */
const addTokenUsage = (inputTokens = 0, outputTokens = 0, model = null) => {
  return (req, res, next) => {
    req.tokensUsed = {
      input: inputTokens,
      output: outputTokens,
      total: inputTokens + outputTokens
    };
    if (model) {
      req.model = model;
    }
    next();
  };
};

/**
 * Middleware to add file metadata to requests
 */
const addFileMetadata = (filename, fileSize, fileType, operation, processingTime = null) => {
  return (req, res, next) => {
    req.fileMetadata = {
      filename,
      fileSize,
      fileType,
      operation,
      processingTime
    };
    next();
  };
};

/**
 * Middleware to add search metadata to requests
 */
const addSearchMetadata = (query, resultsCount, searchType = 'meilisearch') => {
  return (req, res, next) => {
    req.searchMetadata = {
      query: query?.substring(0, 200), // Limit query length
      resultsCount,
      searchType,
      indexUsed: 'conversations'
    };
    next();
  };
};

/**
 * Middleware to add speech metadata to requests
 */
const addSpeechMetadata = (operationType, metadata) => {
  return (req, res, next) => {
    req.speechMetadata = {
      operationType,
      ...metadata
    };
    next();
  };
};

/**
 * Middleware to add MCP metadata to requests
 */
const addMCPMetadata = (serverName, operationType, toolName = null) => {
  return (req, res, next) => {
    req.mcpMetadata = {
      serverName,
      operationType,
      toolName,
      connectionStatus: 'processing'
    };
    next();
  };
};

module.exports = {
  apiTrackingMiddleware,
  addTokenUsage,
  addFileMetadata,
  addSearchMetadata,
  addSpeechMetadata,
  addMCPMetadata
};