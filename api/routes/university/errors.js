const express = require('express');
const { logger } = require('@librechat/data-schemas');
const { authenticateRequest, requireUniversityAdmin } = require('../../server/middleware');
const { checkRoleOrHigher } = require('~/server/middleware/roles/university');
const { getUniversityErrorHandler } = require('../../services/UniversityErrorHandler');
const { getWebSocketErrorHandler } = require('../../services/WebSocketErrorHandler');

const router = express.Router();

/**
 * Get comprehensive error statistics
 * GET /api/university/errors/stats
 */
router.get('/stats', authenticateRequest, checkRoleOrHigher('UNIVERSITY_ADMIN'), async (req, res) => {
  try {
    const universityErrorHandler = getUniversityErrorHandler();
    const webSocketErrorHandler = getWebSocketErrorHandler();
    
    const universityStats = universityErrorHandler.getErrorStats();
    const webSocketStats = webSocketErrorHandler.getErrorStats();
    
    res.json({
      success: true,
      data: {
        university: universityStats,
        webSocket: webSocketStats,
        combined: {
          totalErrors: universityStats.totalErrors + webSocketStats.recentErrors.length,
          activeConnections: webSocketStats.totalConnections,
          activeCircuitBreakers: webSocketStats.activeCircuitBreakers
        }
      },
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    logger.error('[ErrorAPI] Error getting error stats:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get error statistics'
    });
  }
});

/**
 * Get recent errors with pagination
 * GET /api/university/errors/recent
 */
router.get('/recent', authenticateRequest, checkRoleOrHigher('UNIVERSITY_ADMIN'), async (req, res) => {
  try {
    const { limit = 50, offset = 0, category, severity, source } = req.query;
    
    const universityErrorHandler = getUniversityErrorHandler();
    const webSocketErrorHandler = getWebSocketErrorHandler();
    
    let errors = [];
    
    // Get university errors
    const universityErrors = universityErrorHandler.getRecentErrors(200);
    universityErrors.forEach(error => {
      errors.push({
        ...error,
        source: 'university',
        timestamp: error.timestamp
      });
    });
    
    // Get WebSocket errors
    const webSocketStats = webSocketErrorHandler.getErrorStats();
    webSocketStats.recentErrors.forEach(error => {
      errors.push({
        ...error,
        source: 'websocket',
        timestamp: error.timestamp
      });
    });
    
    // Apply filters
    if (category) {
      errors = errors.filter(error => error.category === category);
    }
    
    if (severity) {
      errors = errors.filter(error => error.severity === severity);
    }
    
    if (source) {
      errors = errors.filter(error => error.source === source);
    }
    
    // Sort by timestamp (newest first)
    errors.sort((a, b) => b.timestamp - a.timestamp);
    
    // Apply pagination
    const total = errors.length;
    const startIndex = parseInt(offset);
    const endIndex = startIndex + parseInt(limit);
    const paginatedErrors = errors.slice(startIndex, endIndex);
    
    res.json({
      success: true,
      data: {
        errors: paginatedErrors,
        pagination: {
          total,
          offset: startIndex,
          limit: parseInt(limit),
          hasMore: endIndex < total
        }
      },
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    logger.error('[ErrorAPI] Error getting recent errors:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get recent errors'
    });
  }
});

/**
 * Get error details by ID
 * GET /api/university/errors/:errorId
 */
router.get('/:errorId', authenticateRequest, checkRoleOrHigher('UNIVERSITY_ADMIN'), async (req, res) => {
  try {
    const { errorId } = req.params;
    
    const universityErrorHandler = getUniversityErrorHandler();
    const webSocketErrorHandler = getWebSocketErrorHandler();
    
    // Search in university errors
    const universityErrors = universityErrorHandler.getRecentErrors(1000);
    let error = universityErrors.find(e => e.id === errorId);
    
    if (!error) {
      // Search in WebSocket errors
      const webSocketStats = webSocketErrorHandler.getErrorStats();
      error = webSocketStats.recentErrors.find(e => e.id === errorId);
    }
    
    if (!error) {
      return res.status(404).json({
        success: false,
        error: 'Error not found'
      });
    }
    
    res.json({
      success: true,
      data: error,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    logger.error('[ErrorAPI] Error getting error details:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get error details'
    });
  }
});

/**
 * Clear error history
 * DELETE /api/university/errors/history
 */
router.delete('/history', authenticateRequest, checkRoleOrHigher('UNIVERSITY_ADMIN'), async (req, res) => {
  try {
    const { source } = req.query;
    
    const universityErrorHandler = getUniversityErrorHandler();
    const webSocketErrorHandler = getWebSocketErrorHandler();
    
    let clearedCount = 0;
    
    if (!source || source === 'university') {
      const beforeCount = universityErrorHandler.getErrorStats().totalErrors;
      universityErrorHandler.clearErrorHistory();
      clearedCount += beforeCount;
    }
    
    if (!source || source === 'websocket') {
      const beforeCount = webSocketErrorHandler.getErrorStats().recentErrors.length;
      webSocketErrorHandler.performCleanup();
      clearedCount += beforeCount;
    }
    
    logger.info(`[ErrorAPI] Error history cleared by ${req.user.email}`, {
      source,
      clearedCount
    });
    
    res.json({
      success: true,
      message: 'Error history cleared successfully',
      data: {
        source,
        clearedCount
      }
    });
  } catch (error) {
    logger.error('[ErrorAPI] Error clearing error history:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to clear error history'
    });
  }
});

/**
 * Reset circuit breaker
 * POST /api/university/errors/circuit-breaker/reset
 */
router.post('/circuit-breaker/reset', authenticateRequest, checkRoleOrHigher('UNIVERSITY_ADMIN'), async (req, res) => {
  try {
    const { socketId } = req.body;
    
    if (!socketId) {
      return res.status(400).json({
        success: false,
        error: 'Socket ID is required'
      });
    }
    
    const webSocketErrorHandler = getWebSocketErrorHandler();
    webSocketErrorHandler.resetCircuitBreaker(socketId);
    
    logger.info(`[ErrorAPI] Circuit breaker reset by ${req.user.email}: ${socketId}`);
    
    res.json({
      success: true,
      message: 'Circuit breaker reset successfully',
      data: { socketId }
    });
  } catch (error) {
    logger.error('[ErrorAPI] Error resetting circuit breaker:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to reset circuit breaker'
    });
  }
});

/**
 * Get error trends
 * GET /api/university/errors/trends
 */
router.get('/trends', authenticateRequest, checkRoleOrHigher('UNIVERSITY_ADMIN'), async (req, res) => {
  try {
    const { period = '24h' } = req.query;
    
    const universityErrorHandler = getUniversityErrorHandler();
    const webSocketErrorHandler = getWebSocketErrorHandler();
    
    const now = Date.now();
    let periodMs;
    
    switch (period) {
      case '1h':
        periodMs = 60 * 60 * 1000;
        break;
      case '24h':
        periodMs = 24 * 60 * 60 * 1000;
        break;
      case '7d':
        periodMs = 7 * 24 * 60 * 60 * 1000;
        break;
      default:
        periodMs = 24 * 60 * 60 * 1000;
    }
    
    const startTime = now - periodMs;
    
    // Get university error trends
    const universityErrors = universityErrorHandler.getRecentErrors(1000);
    const universityTrends = this.calculateTrends(universityErrors, startTime);
    
    // Get WebSocket error trends
    const webSocketStats = webSocketErrorHandler.getErrorStats();
    const webSocketTrends = this.calculateTrends(webSocketStats.recentErrors, startTime);
    
    res.json({
      success: true,
      data: {
        period,
        university: universityTrends,
        webSocket: webSocketTrends,
        combined: {
          totalErrors: universityTrends.totalErrors + webSocketTrends.totalErrors,
          errorRate: (universityTrends.errorRate + webSocketTrends.errorRate) / 2,
          topErrors: [...universityTrends.topErrors, ...webSocketTrends.topErrors]
            .sort((a, b) => b.count - a.count)
            .slice(0, 10)
        }
      },
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    logger.error('[ErrorAPI] Error getting error trends:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get error trends'
    });
  }
});

/**
 * Calculate error trends
 */
function calculateTrends(errors, startTime) {
  const recentErrors = errors.filter(error => 
    error.timestamp.getTime() > startTime
  );
  
  const trends = {
    totalErrors: recentErrors.length,
    errorRate: recentErrors.length / ((Date.now() - startTime) / (60 * 60 * 1000)), // errors per hour
    byCategory: {},
    bySeverity: {},
    byHour: Array(24).fill(0),
    topErrors: []
  };
  
  // Count by category
  recentErrors.forEach(error => {
    trends.byCategory[error.category] = (trends.byCategory[error.category] || 0) + 1;
    trends.bySeverity[error.severity] = (trends.bySeverity[error.severity] || 0) + 1;
    
    // Count by hour
    const hour = new Date(error.timestamp).getHours();
    trends.byHour[hour]++;
  });
  
  // Get top errors
  const errorFrequency = new Map();
  recentErrors.forEach(error => {
    const key = `${error.category}:${error.message}`;
    errorFrequency.set(key, (errorFrequency.get(key) || 0) + 1);
  });
  
  trends.topErrors = Array.from(errorFrequency.entries())
    .map(([key, count]) => {
      const [category, message] = key.split(':');
      return { category, message, count };
    })
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);
  
  return trends;
}

/**
 * Add custom alert callback
 * POST /api/university/errors/alerts/callback
 */
router.post('/alerts/callback', authenticateRequest, checkRoleOrHigher('UNIVERSITY_ADMIN'), async (req, res) => {
  try {
    const { url, webhook, email } = req.body;
    
    const universityErrorHandler = getUniversityErrorHandler();
    
    // Create alert callback
    const alertCallback = (alert) => {
      logger.info('[ErrorAPI] Alert triggered:', alert);
      
      // Here you would implement sending alerts to the specified endpoints
      // For example: send webhook, email notification, etc.
      
      if (webhook) {
        // Send webhook notification
        console.log(`[Alert] Webhook would be sent to: ${webhook}`, alert);
      }
      
      if (email) {
        // Send email notification
        console.log(`[Alert] Email would be sent to: ${email}`, alert);
      }
    };
    
    universityErrorHandler.addAlertCallback(alertCallback);
    
    logger.info(`[ErrorAPI] Alert callback added by ${req.user.email}`, {
      url,
      webhook,
      email
    });
    
    res.json({
      success: true,
      message: 'Alert callback added successfully',
      data: { url, webhook, email }
    });
  } catch (error) {
    logger.error('[ErrorAPI] Error adding alert callback:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to add alert callback'
    });
  }
});

/**
 * Test error handling
 * POST /api/university/errors/test
 */
router.post('/test', authenticateRequest, checkRoleOrHigher('UNIVERSITY_ADMIN'), async (req, res) => {
  try {
    const { type, message } = req.body;
    
    const universityErrorHandler = getUniversityErrorHandler();
    
    // Create test error based on type
    let testError;
    switch (type) {
      case 'validation':
        testError = new Error(message || 'Test validation error');
        testError.name = 'ValidationError';
        break;
      case 'authentication':
        testError = new Error(message || 'Test authentication error');
        testError.name = 'AuthenticationError';
        break;
      case 'database':
        testError = new Error(message || 'Test database error');
        testError.name = 'MongoError';
        break;
      default:
        testError = new Error(message || 'Test error');
    }
    
    // Handle the test error
    const errorResponse = universityErrorHandler.handleError(testError, {
      test: true,
      triggeredBy: req.user.email
    });
    
    logger.info(`[ErrorAPI] Test error triggered by ${req.user.email}`, {
      type,
      message,
      errorId: errorResponse.error.id
    });
    
    res.json({
      success: true,
      message: 'Test error handled successfully',
      data: {
        type,
        errorId: errorResponse.error.id,
        errorResponse
      }
    });
  } catch (error) {
    logger.error('[ErrorAPI] Error testing error handling:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to test error handling'
    });
  }
});

module.exports = router;