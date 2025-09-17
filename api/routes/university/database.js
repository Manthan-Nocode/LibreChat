const express = require('express');
const { getDatabaseQueryOptimizer } = require('../../services/DatabaseQueryOptimizer');
const { logger } = require('@librechat/data-schemas');
const { authenticateRequest, requireUniversityAdmin } = require('../../server/middleware');
const { checkRoleOrHigher } = require('~/server/middleware/roles/university');

const router = express.Router();

/**
 * Get query optimization dashboard
 * GET /api/university/performance/database/dashboard
 */
router.get('/dashboard', authenticateRequest, checkRoleOrHigher('UNIVERSITY_ADMIN'), async (req, res) => {
  try {
    const optimizer = getDatabaseQueryOptimizer();
    const dashboard = optimizer.getOptimizationDashboard();
    
    res.json({
      success: true,
      data: dashboard,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    logger.error('[DatabaseAPI] Error getting dashboard:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get optimization dashboard'
    });
  }
});

/**
 * Get query performance metrics
 * GET /api/university/performance/database/metrics
 */
router.get('/metrics', authenticateRequest, checkRoleOrHigher('UNIVERSITY_ADMIN'), async (req, res) => {
  try {
    const { timeRange = '1h', collection } = req.query;
    
    const optimizer = getDatabaseQueryOptimizer();
    const metrics = optimizer.getQueryMetrics(timeRange, collection);
    
    res.json({
      success: true,
      data: metrics,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    logger.error('[DatabaseAPI] Error getting metrics:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get query metrics'
    });
  }
});

/**
 * Get slow queries report
 * GET /api/university/performance/database/slow-queries
 */
router.get('/slow-queries', authenticateRequest, checkRoleOrHigher('UNIVERSITY_ADMIN'), async (req, res) => {
  try {
    const { threshold, limit = 50 } = req.query;
    
    const optimizer = getDatabaseQueryOptimizer();
    const slowQueries = optimizer.getSlowQueries(threshold ? parseInt(threshold) : undefined, parseInt(limit));
    
    res.json({
      success: true,
      data: {
        queries: slowQueries,
        threshold: threshold || optimizer.config.slowQueryThreshold,
        count: slowQueries.length
      },
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    logger.error('[DatabaseAPI] Error getting slow queries:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get slow queries'
    });
  }
});

/**
 * Get optimization suggestions
 * GET /api/university/performance/database/suggestions
 */
router.get('/suggestions', authenticateRequest, checkRoleOrHigher('UNIVERSITY_ADMIN'), async (req, res) => {
  try {
    const { collection, type } = req.query;
    
    const optimizer = getDatabaseQueryOptimizer();
    const suggestions = optimizer.getOptimizationSuggestions(collection, type);
    
    res.json({
      success: true,
      data: {
        suggestions,
        count: suggestions.length,
        filters: { collection, type }
      },
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    logger.error('[DatabaseAPI] Error getting suggestions:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get optimization suggestions'
    });
  }
});

/**
 * Get index usage statistics
 * GET /api/university/performance/database/indexes
 */
router.get('/indexes', authenticateRequest, checkRoleOrHigher('UNIVERSITY_ADMIN'), async (req, res) => {
  try {
    const optimizer = getDatabaseQueryOptimizer();
    const indexStats = optimizer.getIndexUsageStats();
    
    res.json({
      success: true,
      data: indexStats,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    logger.error('[DatabaseAPI] Error getting index stats:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get index statistics'
    });
  }
});

/**
 * Get query patterns analysis
 * GET /api/university/performance/database/patterns
 */
router.get('/patterns', authenticateRequest, checkRoleOrHigher('UNIVERSITY_ADMIN'), async (req, res) => {
  try {
    const { collection, limit = 20 } = req.query;
    
    const optimizer = getDatabaseQueryOptimizer();
    const patterns = optimizer.getQueryPatterns(collection, parseInt(limit));
    
    res.json({
      success: true,
      data: {
        patterns,
        count: patterns.length,
        filters: { collection }
      },
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    logger.error('[DatabaseAPI] Error getting query patterns:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get query patterns'
    });
  }
});

/**
 * Optimize queries automatically
 * POST /api/university/performance/database/optimize
 */
router.post('/optimize', authenticateRequest, checkRoleOrHigher('UNIVERSITY_ADMIN'), async (req, res) => {
  try {
    const { collection, queryHash, options = {} } = req.body;
    
    const optimizer = getDatabaseQueryOptimizer();
    const result = await optimizer.optimizeQueries(collection, queryHash, options);
    
    logger.info(`[DatabaseAPI] Query optimization performed by ${req.user.email}`, {
      collection,
      queryHash,
      options,
      result
    });
    
    res.json({
      success: true,
      message: 'Query optimization completed',
      data: result
    });
  } catch (error) {
    logger.error('[DatabaseAPI] Error optimizing queries:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to optimize queries'
    });
  }
});

/**
 * Create recommended indexes
 * POST /api/university/performance/database/indexes/create
 */
router.post('/indexes/create', authenticateRequest, checkRoleOrHigher('UNIVERSITY_ADMIN'), async (req, res) => {
  try {
    const { indexes } = req.body;
    
    if (!indexes || !Array.isArray(indexes)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid indexes data'
      });
    }
    
    const optimizer = getDatabaseQueryOptimizer();
    const results = await optimizer.createIndexes(indexes);
    
    logger.info(`[DatabaseAPI] Index creation performed by ${req.user.email}`, {
      indexes,
      results
    });
    
    res.json({
      success: true,
      message: 'Index creation completed',
      data: results
    });
  } catch (error) {
    logger.error('[DatabaseAPI] Error creating indexes:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to create indexes'
    });
  }
});

/**
 * Drop unused indexes
 * DELETE /api/university/performance/database/indexes
 */
router.delete('/indexes', authenticateRequest, checkRoleOrHigher('UNIVERSITY_ADMIN'), async (req, res) => {
  try {
    const { collection, indexNames } = req.body;
    
    if (!indexNames || !Array.isArray(indexNames)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid index names'
      });
    }
    
    const optimizer = getDatabaseQueryOptimizer();
    const results = await optimizer.dropIndexes(collection, indexNames);
    
    logger.info(`[DatabaseAPI] Index removal performed by ${req.user.email}`, {
      collection,
      indexNames,
      results
    });
    
    res.json({
      success: true,
      message: 'Index removal completed',
      data: results
    });
  } catch (error) {
    logger.error('[DatabaseAPI] Error dropping indexes:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to drop indexes'
    });
  }
});

/**
 * Analyze collection performance
 * POST /api/university/performance/database/analyze
 */
router.post('/analyze', authenticateRequest, checkRoleOrHigher('UNIVERSITY_ADMIN'), async (req, res) => {
  try {
    const { collection, options = {} } = req.body;
    
    if (!collection) {
      return res.status(400).json({
        success: false,
        error: 'Collection name is required'
      });
    }
    
    const optimizer = getDatabaseQueryOptimizer();
    const analysis = await optimizer.analyzeCollection(collection, options);
    
    res.json({
      success: true,
      message: 'Collection analysis completed',
      data: analysis
    });
  } catch (error) {
    logger.error('[DatabaseAPI] Error analyzing collection:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to analyze collection'
    });
  }
});

/**
 * Get query execution plan
 * POST /api/university/performance/database/explain
 */
router.post('/explain', authenticateRequest, checkRoleOrHigher('UNIVERSITY_ADMIN'), async (req, res) => {
  try {
    const { collection, query, options = {} } = req.body;
    
    if (!collection || !query) {
      return res.status(400).json({
        success: false,
        error: 'Collection and query are required'
      });
    }
    
    const optimizer = getDatabaseQueryOptimizer();
    const explainPlan = await optimizer.explainQuery(collection, query, options);
    
    res.json({
      success: true,
      data: {
        collection,
        query,
        explainPlan
      }
    });
  } catch (error) {
    logger.error('[DatabaseAPI] Error explaining query:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to explain query'
    });
  }
});

/**
 * Clear query metrics
 * DELETE /api/university/performance/database/metrics
 */
router.delete('/metrics', authenticateRequest, checkRoleOrHigher('UNIVERSITY_ADMIN'), async (req, res) => {
  try {
    const optimizer = getDatabaseQueryOptimizer();
    const beforeStats = {
      queryMetrics: optimizer.queryMetrics.size,
      slowQueries: optimizer.slowQueries.size,
      optimizationSuggestions: optimizer.optimizationSuggestions.size
    };
    
    optimizer.clearMetrics();
    
    const afterStats = {
      queryMetrics: optimizer.queryMetrics.size,
      slowQueries: optimizer.slowQueries.size,
      optimizationSuggestions: optimizer.optimizationSuggestions.size
    };
    
    logger.info(`[DatabaseAPI] Query metrics cleared by ${req.user.email}`, {
      before: beforeStats,
      after: afterStats
    });
    
    res.json({
      success: true,
      message: 'Query metrics cleared successfully',
      data: { before: beforeStats, after: afterStats }
    });
  } catch (error) {
    logger.error('[DatabaseAPI] Error clearing metrics:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to clear metrics'
    });
  }
});

/**
 * Get database optimization configuration
 * GET /api/university/performance/database/config
 */
router.get('/config', authenticateRequest, checkRoleOrHigher('UNIVERSITY_ADMIN'), async (req, res) => {
  try {
    const optimizer = getDatabaseQueryOptimizer();
    
    res.json({
      success: true,
      data: {
        config: optimizer.config,
        thresholds: {
          slowQuery: optimizer.config.slowQueryThreshold,
          verySlowQuery: optimizer.config.verySlowQueryThreshold,
          maxQueryLength: optimizer.config.maxQueryLength
        },
        features: {
          queryCaching: optimizer.config.enableQueryCaching,
          queryAnalysis: optimizer.config.enableQueryAnalysis,
          autoOptimization: optimizer.config.enableAutoOptimization
        }
      }
    });
  } catch (error) {
    logger.error('[DatabaseAPI] Error getting config:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get configuration'
    });
  }
});

/**
 * Update database optimization configuration
 * PUT /api/university/performance/database/config
 */
router.put('/config', authenticateRequest, checkRoleOrHigher('UNIVERSITY_ADMIN'), async (req, res) => {
  try {
    const { config } = req.body;
    
    if (!config || typeof config !== 'object') {
      return res.status(400).json({
        success: false,
        error: 'Invalid configuration data'
      });
    }
    
    const optimizer = getDatabaseQueryOptimizer();
    const oldConfig = { ...optimizer.config };
    
    // Update configuration
    Object.assign(optimizer.config, config);
    
    logger.info(`[DatabaseAPI] Configuration updated by ${req.user.email}`, {
      oldConfig,
      newConfig: optimizer.config
    });
    
    res.json({
      success: true,
      message: 'Configuration updated successfully',
      data: { config: optimizer.config }
    });
  } catch (error) {
    logger.error('[DatabaseAPI] Error updating config:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to update configuration'
    });
  }
});

/**
 * Test query optimization
 * POST /api/university/performance/database/test
 */
router.post('/test', authenticateRequest, checkRoleOrHigher('UNIVERSITY_ADMIN'), async (req, res) => {
  try {
    const { collection, query, iterations = 100 } = req.body;
    
    if (!collection || !query) {
      return res.status(400).json({
        success: false,
        error: 'Collection and query are required'
      });
    }
    
    const optimizer = getDatabaseQueryOptimizer();
    const testResults = await optimizer.testQueryPerformance(collection, query, iterations);
    
    logger.info(`[DatabaseAPI] Query performance test performed by ${req.user.email}`, {
      collection,
      iterations,
      avgExecutionTime: testResults.avgExecutionTime
    });
    
    res.json({
      success: true,
      message: 'Query performance test completed',
      data: testResults
    });
  } catch (error) {
    logger.error('[DatabaseAPI] Error testing query:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to test query'
    });
  }
});

/**
 * Get database performance history
 * GET /api/university/performance/database/history
 */
router.get('/history', authenticateRequest, checkRoleOrHigher('UNIVERSITY_ADMIN'), async (req, res) => {
  try {
    const { timeRange = '24h', metric } = req.query;
    
    const optimizer = getDatabaseQueryOptimizer();
    const history = optimizer.getPerformanceHistory(timeRange, metric);
    
    res.json({
      success: true,
      data: {
        metric,
        timeRange,
        history
      }
    });
  } catch (error) {
    logger.error('[DatabaseAPI] Error getting history:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get performance history'
    });
  }
});

module.exports = router;