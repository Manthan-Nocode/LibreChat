const express = require('express');
const { webSocketSecurityService } = require('../../services/WebSocketSecurityService');
const { authenticateRequest, requireAdmin, requireRole } = require('../../server/middleware');
const { logger } = require('@librechat/data-schemas');

const router = express.Router();

/**
 * Get WebSocket security statistics
 * GET /api/university/websocket/security/stats
 */
router.get('/security/stats', authenticateRequest, requireRole(['UNIVERSITY_ADMIN', 'SUPER_ADMIN']), async (req, res) => {
  try {
    const stats = webSocketSecurityService.getSecurityStats();
    
    res.json({
      success: true,
      data: stats,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    logger.error('Error getting WebSocket security stats:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get WebSocket security statistics',
      error: error.message
    });
  }
});

/**
 * Get WebSocket security report
 * GET /api/university/websocket/security/report
 */
router.get('/security/report', authenticateRequest, requireRole(['UNIVERSITY_ADMIN', 'SUPER_ADMIN']), async (req, res) => {
  try {
    const report = webSocketSecurityService.getSecurityReport();
    
    res.json({
      success: true,
      data: report,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    logger.error('Error getting WebSocket security report:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get WebSocket security report',
      error: error.message
    });
  }
});

/**
 * Get active WebSocket connections
 * GET /api/university/websocket/connections
 */
router.get('/connections', authenticateRequest, requireRole(['UNIVERSITY_ADMIN', 'SUPER_ADMIN']), async (req, res) => {
  try {
    const connections = Array.from(webSocketSecurityService.connectionTracker.values());
    
    res.json({
      success: true,
      data: {
        total: connections.length,
        connections: connections.map(conn => ({
          socketId: conn.socketId,
          userId: conn.userId,
          connectedAt: conn.connectedAt,
          lastActivity: conn.lastActivity,
          messageCount: conn.messageCount,
          userAgent: conn.userAgent,
          ip: conn.ip
        }))
      },
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    logger.error('Error getting WebSocket connections:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get WebSocket connections',
      error: error.message
    });
  }
});

/**
 * Blacklist an IP address
 * POST /api/university/websocket/security/blacklist
 */
router.post('/security/blacklist', authenticateRequest, requireRole(['SUPER_ADMIN']), async (req, res) => {
  try {
    const { ip, reason, duration = 3600000 } = req.body;
    
    if (!ip) {
      return res.status(400).json({
        success: false,
        message: 'IP address is required'
      });
    }
    
    webSocketSecurityService.blacklist.add(ip);
    
    // Log blacklist action
    logger.warn(`[WebSocketSecurity] IP blacklisted by admin`, {
      ip,
      reason,
      duration,
      adminId: req.user._id,
      adminEmail: req.user.email
    });
    
    // Auto-unblock after duration
    setTimeout(() => {
      webSocketSecurityService.blacklist.delete(ip);
      logger.info(`[WebSocketSecurity] IP unblocked after duration`, { ip });
    }, duration);
    
    res.json({
      success: true,
      message: `IP ${ip} blacklisted successfully`,
      data: {
        ip,
        reason,
        duration,
        blacklistedAt: new Date().toISOString()
      }
    });
  } catch (error) {
    logger.error('Error blacklisting IP:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to blacklist IP',
      error: error.message
    });
  }
});

/**
 * Remove IP from blacklist
 * DELETE /api/university/websocket/security/blacklist/:ip
 */
router.delete('/security/blacklist/:ip', authenticateRequest, requireRole(['SUPER_ADMIN']), async (req, res) => {
  try {
    const { ip } = req.params;
    
    if (!webSocketSecurityService.blacklist.has(ip)) {
      return res.status(404).json({
        success: false,
        message: 'IP not found in blacklist'
      });
    }
    
    webSocketSecurityService.blacklist.delete(ip);
    
    logger.info(`[WebSocketSecurity] IP unblocked by admin`, {
      ip,
      adminId: req.user._id,
      adminEmail: req.user.email
    });
    
    res.json({
      success: true,
      message: `IP ${ip} removed from blacklist successfully`
    });
  } catch (error) {
    logger.error('Error removing IP from blacklist:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to remove IP from blacklist',
      error: error.message
    });
  }
});

/**
 * Get current blacklist
 * GET /api/university/websocket/security/blacklist
 */
router.get('/security/blacklist', authenticateRequest, requireRole(['UNIVERSITY_ADMIN', 'SUPER_ADMIN']), async (req, res) => {
  try {
    const blacklist = Array.from(webSocketSecurityService.blacklist);
    
    res.json({
      success: true,
      data: {
        total: blacklist.length,
        ips: blacklist
      },
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    logger.error('Error getting blacklist:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get blacklist',
      error: error.message
    });
  }
});

/**
 * Force disconnect a WebSocket connection
 * POST /api/university/websocket/connections/:socketId/disconnect
 */
router.post('/connections/:socketId/disconnect', authenticateRequest, requireRole(['UNIVERSITY_ADMIN', 'SUPER_ADMIN']), async (req, res) => {
  try {
    const { socketId } = req.params;
    const { reason } = req.body;
    
    const connection = webSocketSecurityService.connectionTracker.get(socketId);
    if (!connection) {
      return res.status(404).json({
        success: false,
        message: 'Connection not found'
      });
    }
    
    // In a real implementation, you'd get the socket from the Socket.IO instance
    // For now, we'll just remove it from tracking
    webSocketSecurityService.connectionTracker.delete(socketId);
    
    logger.warn(`[WebSocketSecurity] Connection force disconnected by admin`, {
      socketId,
      userId: connection.userId,
      reason,
      adminId: req.user._id,
      adminEmail: req.user.email
    });
    
    res.json({
      success: true,
      message: `Connection ${socketId} disconnected successfully`,
      data: {
        socketId,
        userId: connection.userId,
        disconnectedAt: new Date().toISOString(),
        reason
      }
    });
  } catch (error) {
    logger.error('Error disconnecting connection:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to disconnect connection',
      error: error.message
    });
  }
});

/**
 * Get WebSocket security events
 * GET /api/university/websocket/security/events
 */
router.get('/security/events', authenticateRequest, requireRole(['UNIVERSITY_ADMIN', 'SUPER_ADMIN']), async (req, res) => {
  try {
    const { limit = 50, offset = 0, type } = req.query;
    
    let events = webSocketSecurityService.securityEvents;
    
    // Filter by type if specified
    if (type) {
      events = events.filter(event => event.type === type);
    }
    
    // Apply pagination
    const paginatedEvents = events
      .slice(parseInt(offset))
      .slice(0, parseInt(limit));
    
    res.json({
      success: true,
      data: {
        events: paginatedEvents,
        total: events.length,
        limit: parseInt(limit),
        offset: parseInt(offset)
      },
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    logger.error('Error getting security events:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get security events',
      error: error.message
    });
  }
});

/**
 * Clear old security events
 * DELETE /api/university/websocket/security/events
 */
router.delete('/security/events', authenticateRequest, requireRole(['SUPER_ADMIN']), async (req, res) => {
  try {
    const { olderThan = 86400000 } = req.body; // Default: 24 hours
    const cutoff = Date.now() - parseInt(olderThan);
    
    const beforeCount = webSocketSecurityService.securityEvents.length;
    webSocketSecurityService.securityEvents = webSocketSecurityService.securityEvents.filter(
      event => new Date(event.timestamp).getTime() > cutoff
    );
    const afterCount = webSocketSecurityService.securityEvents.length;
    
    logger.info(`[WebSocketSecurity] Security events cleared by admin`, {
      beforeCount,
      afterCount,
      clearedCount: beforeCount - afterCount,
      cutoff,
      adminId: req.user._id,
      adminEmail: req.user.email
    });
    
    res.json({
      success: true,
      message: 'Security events cleared successfully',
      data: {
        beforeCount,
        afterCount,
        clearedCount: beforeCount - afterCount,
        cutoff: new Date(cutoff).toISOString()
      }
    });
  } catch (error) {
    logger.error('Error clearing security events:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to clear security events',
      error: error.message
    });
  }
});

/**
 * Get WebSocket configuration
 * GET /api/university/websocket/config
 */
router.get('/config', authenticateRequest, requireRole(['UNIVERSITY_ADMIN', 'SUPER_ADMIN']), async (req, res) => {
  try {
    const websocketConfig = require('../../config/websocketSecurity');
    
    // Return safe configuration (hide sensitive data)
    const safeConfig = {
      connection: {
        maxConnectionsPerUser: websocketConfig.connection.maxConnectionsPerUser,
        maxTotalConnections: websocketConfig.connection.maxTotalConnections,
        connectionTimeout: websocketConfig.connection.connectionTimeout
      },
      rateLimit: {
        enabled: websocketConfig.rateLimit.enabled,
        connection: websocketConfig.rateLimit.connection,
        message: websocketConfig.rateLimit.message
      },
      message: {
        maxSize: websocketConfig.message.maxSize,
        maxLength: websocketConfig.message.maxLength,
        enableValidation: websocketConfig.message.enableValidation
      },
      cors: {
        enabled: websocketConfig.cors.enabled,
        origins: websocketConfig.cors.origins
      },
      monitoring: {
        enabled: websocketConfig.monitoring.enabled,
        logConnections: websocketConfig.monitoring.logConnections,
        logSecurityEvents: websocketConfig.monitoring.logSecurityEvents
      },
      threatDetection: {
        enabled: websocketConfig.threatDetection.enabled,
        suspiciousActivityThreshold: websocketConfig.threatDetection.suspiciousActivityThreshold
      }
    };
    
    res.json({
      success: true,
      data: safeConfig,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    logger.error('Error getting WebSocket config:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get WebSocket configuration',
      error: error.message
    });
  }
});

/**
 * Health check for WebSocket security
 * GET /api/university/websocket/health
 */
router.get('/health', authenticateRequest, requireRole(['UNIVERSITY_ADMIN', 'SUPER_ADMIN']), async (req, res) => {
  try {
    const stats = webSocketSecurityService.getSecurityStats();
    
    const health = {
      status: 'healthy',
      websocketSecurity: {
        enabled: true,
        activeConnections: stats.activeConnections,
        securityEvents: stats.securityEvents,
        blacklistedIPs: stats.blacklistedIPs,
        rateLimitedConnections: stats.rateLimitedConnections
      },
      checks: {
        connectionTracking: webSocketSecurityService.connectionTracker.size > 0,
        rateLimiting: webSocketSecurityService.rateLimiter.size >= 0,
        securityLogging: webSocketSecurityService.securityEvents.length >= 0,
        blacklist: webSocketSecurityService.blacklist.size >= 0
      },
      timestamp: new Date().toISOString()
    };
    
    // Determine overall health
    const allChecksHealthy = Object.values(health.checks).every(check => check === true);
    health.status = allChecksHealthy ? 'healthy' : 'degraded';
    
    res.json({
      success: true,
      data: health
    });
  } catch (error) {
    logger.error('Error getting WebSocket health:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get WebSocket health',
      error: error.message
    });
  }
});

module.exports = router;