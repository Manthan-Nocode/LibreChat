const express = require('express');
const { logger } = require('@librechat/data-schemas');
const { authenticateRequest, requireUniversityAdmin } = require('../../server/middleware');
const { checkRoleOrHigher } = require('~/server/middleware/roles/university');
const { getPerformanceMonitoringService } = require('../../services/PerformanceMonitoringService');
const { getWebSocketPerformanceMonitor } = require('../../services/WebSocketPerformanceMonitor');

const router = express.Router();

/**
 * Get real-time performance metrics
 * GET /api/university/performance/realtime
 */
router.get('/realtime', authenticateRequest, checkRoleOrHigher('UNIVERSITY_ADMIN'), async (req, res) => {
  try {
    const performanceService = getPerformanceMonitoringService();
    const realtimeMetrics = performanceService.getRealtimeMetrics();
    
    res.json({
      success: true,
      data: realtimeMetrics,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    logger.error('[PerformanceAPI] Error getting realtime metrics:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get realtime metrics'
    });
  }
});

/**
 * Get performance summary
 * GET /api/university/performance/summary
 */
router.get('/summary', authenticateRequest, checkRoleOrHigher('UNIVERSITY_ADMIN'), async (req, res) => {
  try {
    const performanceService = getPerformanceMonitoringService();
    const summary = performanceService.getPerformanceSummary();
    
    res.json({
      success: true,
      data: summary,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    logger.error('[PerformanceAPI] Error getting performance summary:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get performance summary'
    });
  }
});

/**
 * Get performance report
 * GET /api/university/performance/report
 */
router.get('/report', authenticateRequest, checkRoleOrHigher('UNIVERSITY_ADMIN'), async (req, res) => {
  try {
    const { timeRange = '1h' } = req.query;
    
    const performanceService = getPerformanceMonitoringService();
    const report = performanceService.getPerformanceReport(timeRange);
    
    res.json({
      success: true,
      data: report,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    logger.error('[PerformanceAPI] Error getting performance report:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get performance report'
    });
  }
});

/**
 * Get WebSocket performance metrics
 * GET /api/university/performance/websocket
 */
router.get('/websocket', authenticateRequest, checkRoleOrHigher('UNIVERSITY_ADMIN'), async (req, res) => {
  try {
    const wsMonitor = getWebSocketPerformanceMonitor();
    const report = wsMonitor.getPerformanceReport();
    
    res.json({
      success: true,
      data: report,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    logger.error('[PerformanceAPI] Error getting WebSocket performance:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get WebSocket performance'
    });
  }
});

/**
 * Get connection details
 * GET /api/university/performance/connections/:connectionId
 */
router.get('/connections/:connectionId', authenticateRequest, checkRoleOrHigher('UNIVERSITY_ADMIN'), async (req, res) => {
  try {
    const { connectionId } = req.params;
    
    const wsMonitor = getWebSocketPerformanceMonitor();
    const connectionDetails = wsMonitor.getConnectionDetails(connectionId);
    
    if (!connectionDetails) {
      return res.status(404).json({
        success: false,
        error: 'Connection not found'
      });
    }
    
    res.json({
      success: true,
      data: connectionDetails,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    logger.error('[PerformanceAPI] Error getting connection details:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get connection details'
    });
  }
});

/**
 * Get room performance details
 * GET /api/university/performance/rooms/:roomName
 */
router.get('/rooms/:roomName', authenticateRequest, checkRoleOrHigher('UNIVERSITY_ADMIN'), async (req, res) => {
  try {
    const { roomName } = req.params;
    
    const wsMonitor = getWebSocketPerformanceMonitor();
    const roomDetails = wsMonitor.getRoomDetails(roomName);
    
    res.json({
      success: true,
      data: roomDetails,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    logger.error('[PerformanceAPI] Error getting room details:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get room details'
    });
  }
});

/**
 * Get performance alerts
 * GET /api/university/performance/alerts
 */
router.get('/alerts', authenticateRequest, checkRoleOrHigher('UNIVERSITY_ADMIN'), async (req, res) => {
  try {
    const { limit = 50, offset = 0, severity } = req.query;
    
    const performanceService = getPerformanceMonitoringService();
    const alerts = performanceService.alerts;
    
    // Apply filters
    let filteredAlerts = alerts;
    if (severity) {
      filteredAlerts = alerts.filter(alert => 
        alert.data.severity === severity
      );
    }
    
    // Apply pagination
    const total = filteredAlerts.length;
    const startIndex = parseInt(offset);
    const endIndex = startIndex + parseInt(limit);
    const paginatedAlerts = filteredAlerts.slice(startIndex, endIndex);
    
    res.json({
      success: true,
      data: {
        alerts: paginatedAlerts,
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
    logger.error('[PerformanceAPI] Error getting alerts:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get alerts'
    });
  }
});

/**
 * Get performance thresholds
 * GET /api/university/performance/thresholds
 */
router.get('/thresholds', authenticateRequest, checkRoleOrHigher('UNIVERSITY_ADMIN'), async (req, res) => {
  try {
    const performanceService = getPerformanceMonitoringService();
    
    res.json({
      success: true,
      data: {
        thresholds: performanceService.thresholds,
        config: performanceService.config
      },
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    logger.error('[PerformanceAPI] Error getting thresholds:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get thresholds'
    });
  }
});

/**
 * Update performance thresholds
 * PUT /api/university/performance/thresholds
 */
router.put('/thresholds', authenticateRequest, checkRoleOrHigher('UNIVERSITY_ADMIN'), async (req, res) => {
  try {
    const { thresholds } = req.body;
    
    if (!thresholds || typeof thresholds !== 'object') {
      return res.status(400).json({
        success: false,
        error: 'Invalid thresholds data'
      });
    }
    
    const performanceService = getPerformanceMonitoringService();
    
    // Update thresholds
    Object.assign(performanceService.thresholds, thresholds);
    
    logger.info(`[PerformanceAPI] Thresholds updated by ${req.user.email}`, thresholds);
    
    res.json({
      success: true,
      message: 'Thresholds updated successfully',
      data: { thresholds: performanceService.thresholds }
    });
  } catch (error) {
    logger.error('[PerformanceAPI] Error updating thresholds:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to update thresholds'
    });
  }
});

/**
 * Get performance metrics history
 * GET /api/university/performance/history
 */
router.get('/history', authenticateRequest, checkRoleOrHigher('UNIVERSITY_ADMIN'), async (req, res) => {
  try {
    const { metricType, timeRange = '1h' } = req.query;
    
    const performanceService = getPerformanceMonitoringService();
    const report = performanceService.getPerformanceReport(timeRange);
    
    let historyData;
    
    switch (metricType) {
      case 'http':
        historyData = report.http;
        break;
      case 'database':
        historyData = report.database;
        break;
      case 'websocket':
        historyData = report.websocket;
        break;
      case 'external':
        historyData = report.external;
        break;
      case 'system':
        historyData = report.system;
        break;
      default:
        historyData = report;
    }
    
    res.json({
      success: true,
      data: {
        metricType,
        timeRange,
        history: historyData
      },
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    logger.error('[PerformanceAPI] Error getting performance history:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get performance history'
    });
  }
});

/**
 * Add performance alert callback
 * POST /api/university/performance/alerts/callback
 */
router.post('/alerts/callback', authenticateRequest, checkRoleOrHigher('UNIVERSITY_ADMIN'), async (req, res) => {
  try {
    const { url, webhook, email } = req.body;
    
    const performanceService = getPerformanceMonitoringService();
    
    // Create alert callback
    const alertCallback = (alert) => {
      logger.info('[PerformanceAPI] Performance alert triggered:', alert);
      
      // Here you would implement sending alerts to the specified endpoints
      // For example: send webhook, email notification, etc.
      
      if (webhook) {
        // Send webhook notification
        console.log(`[Performance Alert] Webhook would be sent to: ${webhook}`, alert);
      }
      
      if (email) {
        // Send email notification
        console.log(`[Performance Alert] Email would be sent to: ${email}`, alert);
      }
    };
    
    performanceService.addAlertCallback(alertCallback);
    
    logger.info(`[PerformanceAPI] Alert callback added by ${req.user.email}`, {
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
    logger.error('[PerformanceAPI] Error adding alert callback:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to add alert callback'
    });
  }
});

/**
 * Clear performance alerts
 * DELETE /api/university/performance/alerts
 */
router.delete('/alerts', authenticateRequest, checkRoleOrHigher('UNIVERSITY_ADMIN'), async (req, res) => {
  try {
    const performanceService = getPerformanceMonitoringService();
    const clearedCount = performanceService.alerts.length;
    
    performanceService.alerts = [];
    
    logger.info(`[PerformanceAPI] Alerts cleared by ${req.user.email}`, {
      clearedCount
    });
    
    res.json({
      success: true,
      message: 'Alerts cleared successfully',
      data: { clearedCount }
    });
  } catch (error) {
    logger.error('[PerformanceAPI] Error clearing alerts:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to clear alerts'
    });
  }
});

/**
 * Get performance configuration
 * GET /api/university/performance/config
 */
router.get('/config', authenticateRequest, checkRoleOrHigher('UNIVERSITY_ADMIN'), async (req, res) => {
  try {
    const performanceService = getPerformanceMonitoringService();
    const wsMonitor = getWebSocketPerformanceMonitor();
    
    res.json({
      success: true,
      data: {
        monitoring: performanceService.config,
        websocket: wsMonitor.config,
        thresholds: performanceService.thresholds
      },
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    logger.error('[PerformanceAPI] Error getting config:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get config'
    });
  }
});

/**
 * Test performance monitoring
 * POST /api/university/performance/test
 */
router.post('/test', authenticateRequest, checkRoleOrHigher('UNIVERSITY_ADMIN'), async (req, res) => {
  try {
    const { type, value } = req.body;
    
    const performanceService = getPerformanceMonitoringService();
    
    // Record test metric
    performanceService.recordCustomMetric(`test_${type}`, value, {
      test: true,
      triggeredBy: req.user.email
    });
    
    logger.info(`[PerformanceAPI] Test metric recorded by ${req.user.email}`, {
      type,
      value
    });
    
    res.json({
      success: true,
      message: 'Test metric recorded successfully',
      data: { type, value }
    });
  } catch (error) {
    logger.error('[PerformanceAPI] Error testing performance monitoring:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to test performance monitoring'
    });
  }
});

/**
 * Cleanup performance metrics
 * POST /api/university/performance/cleanup
 */
router.post('/cleanup', authenticateRequest, checkRoleOrHigher('UNIVERSITY_ADMIN'), async (req, res) => {
  try {
    const performanceService = getPerformanceMonitoringService();
    const wsMonitor = getWebSocketPerformanceMonitor();
    
    const beforeStats = {
      historySize: performanceService.performanceHistory.length,
      alerts: performanceService.alerts.length,
      httpMetrics: performanceService.metrics.http.size,
      dbMetrics: performanceService.metrics.database.size,
      wsMetrics: performanceService.metrics.websocket.size
    };
    
    // Perform cleanup
    performanceService.performanceHistory = [];
    performanceService.alerts = [];
    performanceService.metrics.http.clear();
    performanceService.metrics.database.clear();
    performanceService.metrics.websocket.clear();
    performanceService.metrics.external.clear();
    performanceService.metrics.custom.clear();
    
    wsMonitor.cleanup();
    
    const afterStats = {
      historySize: performanceService.performanceHistory.length,
      alerts: performanceService.alerts.length,
      httpMetrics: performanceService.metrics.http.size,
      dbMetrics: performanceService.metrics.database.size,
      wsMetrics: performanceService.metrics.websocket.size
    };
    
    logger.info(`[PerformanceAPI] Performance cleanup performed by ${req.user.email}`, {
      before: beforeStats,
      after: afterStats
    });
    
    res.json({
      success: true,
      message: 'Performance cleanup completed successfully',
      data: { before: beforeStats, after: afterStats }
    });
  } catch (error) {
    logger.error('[PerformanceAPI] Error performing cleanup:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to perform cleanup'
    });
  }
});

module.exports = router;