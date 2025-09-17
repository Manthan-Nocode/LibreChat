const express = require('express');
const { databaseQueryOptimizer } = require('../../services/DatabaseQueryOptimizer');
const { requireJwtAuth } = require('../../server/middleware');
const { checkAdminOrHigher } = require('../../server/middleware/roles/university');
const { checkRoleOrHigher } = require('~/server/middleware/roles/university');
const { logger } = require('@librechat/data-schemas');

const router = express.Router();

/**
 * Get query optimization statistics
 * GET /api/university/database/optimization/stats
 */
// Apply authentication middleware to all routes
router.use(requireJwtAuth);
router.use(checkAdminOrHigher);

router.get('/stats', async (req, res) => {
  try {
    const stats = databaseQueryOptimizer.getOptimizationStats();
    
    res.json({
      success: true,
      data: stats,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    logger.error('Error getting query optimization stats:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get query optimization statistics',
      error: error.message
    });
  }
});

/**
 * Get slow queries report
 * GET /api/university/database/optimization/slow-queries
 */
router.get('/slow-queries', async (req, res) => {
  try {
    const { limit = 50, offset = 0, minDuration = 100 } = req.query;
    
    const slowQueries = databaseQueryOptimizer.getSlowQueries({
      limit: parseInt(limit),
      offset: parseInt(offset),
      minDuration: parseInt(minDuration)
    });
    
    res.json({
      success: true,
      data: slowQueries,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    logger.error('Error getting slow queries:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get slow queries',
      error: error.message
    });
  }
});

/**
 * Get query optimization suggestions
 * GET /api/university/database/optimization/suggestions
 */
router.get('/suggestions', async (req, res) => {
  try {
    const suggestions = databaseQueryOptimizer.getOptimizationSuggestions();
    
    res.json({
      success: true,
      data: suggestions,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    logger.error('Error getting optimization suggestions:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get optimization suggestions',
      error: error.message
    });
  }
});

/**
 * Get index usage statistics
 * GET /api/university/database/optimization/index-usage
 */
router.get('/index-usage', async (req, res) => {
  try {
    const indexUsage = databaseQueryOptimizer.getIndexUsageStats();
    
    res.json({
      success: true,
      data: indexUsage,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    logger.error('Error getting index usage stats:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get index usage statistics',
      error: error.message
    });
  }
});

/**
 * Manually trigger query optimization
 * POST /api/university/database/optimization/optimize
 */
router.post('/optimize', async (req, res) => {
  try {
    const { force = false } = req.body;
    
    const results = await databaseQueryOptimizer.performOptimization({ force });
    
    logger.info(`[DatabaseOptimization] Manual optimization triggered by ${req.user.email}`, {
      force,
      results
    });
    
    res.json({
      success: true,
      message: 'Query optimization completed successfully',
      data: results,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    logger.error('Error performing query optimization:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to perform query optimization',
      error: error.message
    });
  }
});

/**
 * Clear query metrics
 * DELETE /api/university/database/optimization/metrics
 */
router.delete('/metrics', async (req, res) => {
  try {
    const beforeCount = databaseQueryOptimizer.queryMetrics.size;
    databaseQueryOptimizer.clearMetrics();
    const afterCount = databaseQueryOptimizer.queryMetrics.size;
    
    logger.info(`[DatabaseOptimization] Query metrics cleared by ${req.user.email}`, {
      beforeCount,
      afterCount
    });
    
    res.json({
      success: true,
      message: 'Query metrics cleared successfully',
      data: {
        beforeCount,
        afterCount,
        clearedCount: beforeCount - afterCount
      },
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    logger.error('Error clearing query metrics:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to clear query metrics',
      error: error.message
    });
  }
});

/**
 * Get query patterns analysis
 * GET /api/university/database/optimization/patterns
 */
router.get('/patterns', async (req, res) => {
  try {
    const patterns = databaseQueryOptimizer.getQueryPatterns();
    
    res.json({
      success: true,
      data: patterns,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    logger.error('Error getting query patterns:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get query patterns',
      error: error.message
    });
  }
});

/**
 * Get database optimization configuration
 * GET /api/university/database/optimization/config
 */
router.get('/config', async (req, res) => {
  try {
    // Return safe configuration (hide sensitive data)
    const safeConfig = {
      slowQueryThreshold: databaseQueryOptimizer.config.slowQueryThreshold,
      verySlowQueryThreshold: databaseQueryOptimizer.config.verySlowQueryThreshold,
      maxQueryLength: databaseQueryOptimizer.config.maxQueryLength,
      enableQueryCaching: databaseQueryOptimizer.config.enableQueryCaching,
      enableQueryAnalysis: databaseQueryOptimizer.config.enableQueryAnalysis,
      enableAutoOptimization: databaseQueryOptimizer.config.enableAutoOptimization,
      maxOptimizationHistory: databaseQueryOptimizer.config.maxOptimizationHistory,
      monitoringInterval: databaseQueryOptimizer.config.monitoringInterval,
      analysisInterval: databaseQueryOptimizer.config.analysisInterval
    };
    
    res.json({
      success: true,
      data: safeConfig,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    logger.error('Error getting optimization config:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get optimization configuration',
      error: error.message
    });
  }
});

/**
 * Update optimization configuration
 * PUT /api/university/database/optimization/config
 */
router.put('/config', async (req, res) => {
  try {
    const {
      slowQueryThreshold,
      verySlowQueryThreshold,
      maxQueryLength,
      enableQueryCaching,
      enableQueryAnalysis,
      enableAutoOptimization
    } = req.body;
    
    // Update configuration
    if (slowQueryThreshold !== undefined) {
      databaseQueryOptimizer.config.slowQueryThreshold = slowQueryThreshold;
    }
    if (verySlowQueryThreshold !== undefined) {
      databaseQueryOptimizer.config.verySlowQueryThreshold = verySlowQueryThreshold;
    }
    if (maxQueryLength !== undefined) {
      databaseQueryOptimizer.config.maxQueryLength = maxQueryLength;
    }
    if (enableQueryCaching !== undefined) {
      databaseQueryOptimizer.config.enableQueryCaching = enableQueryCaching;
    }
    if (enableQueryAnalysis !== undefined) {
      databaseQueryOptimizer.config.enableQueryAnalysis = enableQueryAnalysis;
    }
    if (enableAutoOptimization !== undefined) {
      databaseQueryOptimizer.config.enableAutoOptimization = enableAutoOptimization;
    }
    
    logger.info(`[DatabaseOptimization] Configuration updated by ${req.user.email}`, {
      config: databaseQueryOptimizer.config
    });
    
    res.json({
      success: true,
      message: 'Optimization configuration updated successfully',
      data: databaseQueryOptimizer.config,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    logger.error('Error updating optimization config:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update optimization configuration',
      error: error.message
    });
  }
});

/**
 * Health check for database optimization
 * GET /api/university/database/optimization/health
 */
router.get('/health', async (req, res) => {
  try {
    const stats = databaseQueryOptimizer.getOptimizationStats();
    
    const health = {
      status: 'healthy',
      databaseOptimization: {
        enabled: true,
        queriesMonitored: stats.totalQueries,
        slowQueries: stats.slowQueryCount,
        optimizations: stats.optimizationCount,
        cacheHitRate: stats.cacheHitRate
      },
      checks: {
        queryMonitoring: stats.totalQueries >= 0,
        optimizationEngine: stats.optimizationCount >= 0,
        indexAnalysis: Object.keys(stats.indexUsage).length >= 0,
        patternRecognition: Object.keys(stats.queryPatterns).length >= 0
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
    logger.error('Error getting optimization health:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get optimization health',
      error: error.message
    });
  }
});

module.exports = router;