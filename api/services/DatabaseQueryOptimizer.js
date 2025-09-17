const { logger } = require('@librechat/data-schemas');
const mongoose = require('mongoose');

/**
 * Database Query Optimization Service
 * Provides comprehensive query optimization, monitoring, and performance analysis
 */

class DatabaseQueryOptimizer {
  constructor() {
    this.queryMetrics = new Map();
    this.queryPatterns = new Map();
    this.slowQueries = new Set();
    this.optimizationSuggestions = new Map();
    this.indexUsageStats = new Map();
    
    this.config = {
      slowQueryThreshold: 100, // ms
      verySlowQueryThreshold: 1000, // ms
      maxQueryLength: 1000, // characters
      enableQueryCaching: true,
      enableQueryAnalysis: true,
      enableAutoOptimization: true,
      maxOptimizationHistory: 1000,
      monitoringInterval: 60000, // 1 minute
      analysisInterval: 5 * 60 * 1000 // 5 minutes
    };
    
    this.optimizationRules = {
      // Index optimization rules
      ensureIndexes: true,
      analyzeIndexUsage: true,
      suggestMissingIndexes: true,
      removeUnusedIndexes: true,
      
      // Query optimization rules
      avoidCollectionScan: true,
      limitResults: true,
      useProjections: true,
      avoidLargeSorts: true,
      useCoveredQueries: true,
      
      // Performance rules
      monitorSlowQueries: true,
      trackQueryPatterns: true,
      analyzeQueryPerformance: true
    };
    
    this.initializeQueryOptimizer();
  }
  
  /**
   * Initialize query optimizer
   */
  initializeQueryOptimizer() {
    // Start query monitoring
    this.startQueryMonitoring();
    
    // Start query analysis
    this.startQueryAnalysis();
    
    // Setup mongoose query monitoring
    this.setupMongooseMonitoring();
    
    logger.info('[DatabaseQueryOptimizer] Query optimization system initialized');
  }
  
  /**
   * Start query monitoring
   */
  startQueryMonitoring() {
    setInterval(() => {
      this.monitorQueryPerformance();
      this.updateIndexUsageStats();
    }, this.config.monitoringInterval);
  }
  
  /**
   * Start query analysis
   */
  startQueryAnalysis() {
    setInterval(() => {
      this.analyzeQueryPatterns();
      this.generateOptimizationSuggestions();
      this.cleanupOldMetrics();
    }, this.config.analysisInterval);
  }
  
  /**
   * Setup mongoose query monitoring
   */
  setupMongooseMonitoring() {
    // Monitor query execution
    const originalExec = mongoose.Query.prototype.exec;
    mongoose.Query.prototype.exec = function(callback) {
      const startTime = Date.now();
      const query = this;
      const optimizer = require('./DatabaseQueryOptimizer').getDatabaseQueryOptimizer();
      
      return originalExec.call(this, function(error, result) {
        const executionTime = Date.now() - startTime;
        
        // Record query metric
        optimizer.recordQueryMetric(query, executionTime, error);
        
        // Apply optimizations if needed
        if (optimizer.config.enableAutoOptimization) {
          optimizer.optimizeQuery(query, executionTime);
        }
        
        // Call original callback
        if (callback) {
          callback.call(this, error, result);
        }
      });
    };
    
    // Monitor aggregation
    const originalAggregate = mongoose.Model.aggregate;
    mongoose.Model.aggregate = function() {
      const pipeline = Array.from(arguments);
      const startTime = Date.now();
      const optimizer = require('./DatabaseQueryOptimizer').getDatabaseQueryOptimizer();
      
      const agg = originalAggregate.apply(this, arguments);
      
      // Store original exec
      const originalExec = agg.exec;
      agg.exec = function(callback) {
        return originalExec.call(this, function(error, result) {
          const executionTime = Date.now() - startTime;
          
          // Record aggregation metric
          optimizer.recordAggregationMetric(this._model.collection.name, pipeline, executionTime, error);
          
          // Call original callback
          if (callback) {
            callback.call(this, error, result);
          }
        });
      };
      
      return agg;
    };
  }
  
  /**
   * Record query metric
   */
  recordQueryMetric(query, executionTime, error = null) {
    const queryInfo = this.extractQueryInfo(query);
    const queryHash = this.generateQueryHash(queryInfo);
    
    const metric = {
      id: `${queryHash}_${Date.now()}`,
      hash: queryHash,
      collection: queryInfo.collection,
      operation: queryInfo.operation,
      filter: queryInfo.filter,
      projection: queryInfo.projection,
      sort: queryInfo.sort,
      limit: queryInfo.limit,
      skip: queryInfo.skip,
      executionTime,
      timestamp: Date.now(),
      error: error !== null,
      indexUsed: null,
      docsExamined: null,
      docsReturned: null
    };
    
    // Try to get execution stats (MongoDB 3.2+)
    try {
      if (query._executionStats) {
        metric.indexUsed = query._executionStats.executionStages?.inputStage?.indexName;
        metric.docsExamined = query._executionStats.executionStats?.totalDocsExamined;
        metric.docsReturned = query._executionStats.executionStats?.nReturned;
      }
    } catch (e) {
      // Execution stats not available
    }
    
    this.queryMetrics.set(metric.id, metric);
    
    // Track slow queries
    if (executionTime > this.config.slowQueryThreshold) {
      this.slowQueries.add(metric.id);
    }
    
    // Track query patterns
    this.trackQueryPattern(queryInfo, executionTime);
    
    // Monitor performance
    if (executionTime > this.config.verySlowQueryThreshold) {
      logger.warn('[DatabaseQueryOptimizer] Very slow query detected:', {
        collection: queryInfo.collection,
        operation: queryInfo.operation,
        executionTime,
        filter: this.sanitizeFilter(queryInfo.filter)
      });
    }
  }
  
  /**
   * Record aggregation metric
   */
  recordAggregationMetric(collection, pipeline, executionTime, error = null) {
    const pipelineHash = this.generatePipelineHash(pipeline);
    
    const metric = {
      id: `agg_${pipelineHash}_${Date.now()}`,
      hash: pipelineHash,
      collection,
      pipeline,
      executionTime,
      timestamp: Date.now(),
      error: error !== null,
      stages: pipeline.length,
      memoryUsed: null,
      docsProcessed: null
    };
    
    this.queryMetrics.set(metric.id, metric);
    
    // Track slow aggregations
    if (executionTime > this.config.slowQueryThreshold) {
      this.slowQueries.add(metric.id);
    }
  }
  
  /**
   * Extract query information
   */
  extractQueryInfo(query) {
    const info = {
      collection: query.model.collection.name,
      operation: this.getOperationType(query),
      filter: query.getFilter(),
      projection: query.getQuery(),
      sort: query.getOptions().sort || {},
      limit: query.getOptions().limit || 0,
      skip: query.getOptions().skip || 0
    };
    
    return info;
  }
  
  /**
   * Get operation type from query
   */
  getOperationType(query) {
    const op = query.op;
    
    switch (op) {
      case 'find': return 'find';
      case 'findOne': return 'findOne';
      case 'update': return 'update';
      case 'updateOne': return 'updateOne';
      case 'updateMany': return 'updateMany';
      case 'delete': return 'delete';
      case 'deleteOne': return 'deleteOne';
      case 'deleteMany': return 'deleteMany';
      case 'count': return 'count';
      case 'distinct': return 'distinct';
      default: return op;
    }
  }
  
  /**
   * Generate query hash
   */
  generateQueryHash(queryInfo) {
    const hashData = {
      collection: queryInfo.collection,
      operation: queryInfo.operation,
      filter: JSON.stringify(queryInfo.filter),
      projection: JSON.stringify(queryInfo.projection),
      sort: JSON.stringify(queryInfo.sort)
    };
    
    return require('crypto')
      .createHash('md5')
      .update(JSON.stringify(hashData))
      .digest('hex');
  }
  
  /**
   * Generate pipeline hash
   */
  generatePipelineHash(pipeline) {
    return require('crypto')
      .createHash('md5')
      .update(JSON.stringify(pipeline))
      .digest('hex');
  }
  
  /**
   * Track query patterns
   */
  trackQueryPattern(queryInfo, executionTime) {
    const patternKey = `${queryInfo.collection}_${queryInfo.operation}`;
    
    if (!this.queryPatterns.has(patternKey)) {
      this.queryPatterns.set(patternKey, {
        count: 0,
        totalTime: 0,
        avgTime: 0,
        minTime: Infinity,
        maxTime: 0,
        queries: []
      });
    }
    
    const pattern = this.queryPatterns.get(patternKey);
    pattern.count++;
    pattern.totalTime += executionTime;
    pattern.avgTime = pattern.totalTime / pattern.count;
    pattern.minTime = Math.min(pattern.minTime, executionTime);
    pattern.maxTime = Math.max(pattern.maxTime, executionTime);
    
    pattern.queries.push({
      executionTime,
      timestamp: Date.now(),
      filter: queryInfo.filter
    });
    
    // Limit query history
    if (pattern.queries.length > 100) {
      pattern.queries = pattern.queries.slice(-100);
    }
  }
  
  /**
   * Monitor query performance
   */
  monitorQueryPerformance() {
    const now = Date.now();
    const recentMetrics = Array.from(this.queryMetrics.values()).filter(
      metric => now - metric.timestamp < this.config.monitoringInterval
    );
    
    // Calculate performance metrics
    const performance = {
      totalQueries: recentMetrics.length,
      slowQueries: recentMetrics.filter(m => m.executionTime > this.config.slowQueryThreshold).length,
      errorQueries: recentMetrics.filter(m => m.error).length,
      averageExecutionTime: recentMetrics.reduce((sum, m) => sum + m.executionTime, 0) / recentMetrics.length || 0,
      collections: this.getCollectionStats(recentMetrics)
    };
    
    // Record performance metric
    const performanceService = require('./PerformanceMonitoringService').getPerformanceMonitoringService();
    performanceService.recordCustomMetric('database_query_performance', performance);
    
    // Check for performance issues
    if (performance.slowQueries > performance.totalQueries * 0.1) {
      logger.warn('[DatabaseQueryOptimizer] High slow query rate:', {
        slowQueries: performance.slowQueries,
        totalQueries: performance.totalQueries,
        rate: (performance.slowQueries / performance.totalQueries * 100).toFixed(2) + '%'
      });
    }
  }
  
  /**
   * Get collection statistics
   */
  getCollectionStats(metrics) {
    const stats = new Map();
    
    metrics.forEach(metric => {
      if (!stats.has(metric.collection)) {
        stats.set(metric.collection, {
          count: 0,
          totalTime: 0,
          avgTime: 0,
          slowQueries: 0
        });
      }
      
      const collection = stats.get(metric.collection);
      collection.count++;
      collection.totalTime += metric.executionTime;
      collection.avgTime = collection.totalTime / collection.count;
      
      if (metric.executionTime > this.config.slowQueryThreshold) {
        collection.slowQueries++;
      }
    });
    
    return Object.fromEntries(stats);
  }
  
  /**
   * Analyze query patterns
   */
  analyzeQueryPatterns() {
    const analysis = {
      totalPatterns: this.queryPatterns.size,
      slowPatterns: 0,
      frequentPatterns: 0,
      topSlowPatterns: [],
      topFrequentPatterns: []
    };
    
    for (const [pattern, data] of this.queryPatterns) {
      if (data.avgTime > this.config.slowQueryThreshold) {
        analysis.slowPatterns++;
      }
      
      if (data.count > 100) {
        analysis.frequentPatterns++;
      }
    }
    
    // Get top slow patterns
    analysis.topSlowPatterns = Array.from(this.queryPatterns.entries())
      .sort((a, b) => b[1].avgTime - a[1].avgTime)
      .slice(0, 10)
      .map(([pattern, data]) => ({
        pattern,
        avgTime: data.avgTime,
        count: data.count
      }));
    
    // Get top frequent patterns
    analysis.topFrequentPatterns = Array.from(this.queryPatterns.entries())
      .sort((a, b) => b[1].count - a[1].count)
      .slice(0, 10)
      .map(([pattern, data]) => ({
        pattern,
        count: data.count,
        avgTime: data.avgTime
      }));
    
    return analysis;
  }
  
  /**
   * Generate optimization suggestions
   */
  generateOptimizationSuggestions() {
    const suggestions = [];
    
    // Analyze slow queries
    for (const queryId of this.slowQueries) {
      const metric = this.queryMetrics.get(queryId);
      if (!metric) continue;
      
      const querySuggestions = this.analyzeQueryForOptimization(metric);
      suggestions.push(...querySuggestions);
    }
    
    // Analyze query patterns
    for (const [pattern, data] of this.queryPatterns) {
      if (data.avgTime > this.config.slowQueryThreshold) {
        const patternSuggestions = this.analyzePatternForOptimization(pattern, data);
        suggestions.push(...patternSuggestions);
      }
    }
    
    // Store suggestions
    suggestions.forEach(suggestion => {
      const key = `${suggestion.type}_${suggestion.target}`;
      this.optimizationSuggestions.set(key, suggestion);
    });
    
    return suggestions;
  }
  
  /**
   * Analyze query for optimization opportunities
   */
  analyzeQueryForOptimization(metric) {
    const suggestions = [];
    
    // Check for missing indexes
    if (this.optimizationRules.suggestMissingIndexes && !metric.indexUsed) {
      const indexSuggestion = this.suggestIndex(metric);
      if (indexSuggestion) {
        suggestions.push(indexSuggestion);
      }
    }
    
    // Check for large result sets
    if (this.optimizationRules.limitResults && !metric.limit && metric.executionTime > this.config.slowQueryThreshold) {
      suggestions.push({
        type: 'limit_results',
        target: metric.collection,
        priority: 'medium',
        description: 'Query without limit may return large result sets',
        suggestion: 'Add appropriate limit() to reduce result set size',
        impact: 'high'
      });
    }
    
    // Check for missing projections
    if (this.optimizationRules.useProjections && !metric.projection && metric.executionTime > this.config.slowQueryThreshold) {
      suggestions.push({
        type: 'use_projection',
        target: metric.collection,
        priority: 'low',
        description: 'Query without projection returns all fields',
        suggestion: 'Add projection to return only required fields',
        impact: 'medium'
      });
    }
    
    // Check for expensive sorts
    if (this.optimizationRules.avoidLargeSorts && metric.sort && Object.keys(metric.sort).length > 0 && !metric.indexUsed) {
      suggestions.push({
        type: 'expensive_sort',
        target: metric.collection,
        priority: 'high',
        description: 'Sort operation without appropriate index',
        suggestion: 'Create compound index for sort fields',
        impact: 'high'
      });
    }
    
    return suggestions;
  }
  
  /**
   * Analyze pattern for optimization opportunities
   */
  analyzePatternForOptimization(pattern, data) {
    const suggestions = [];
    const [collection, operation] = pattern.split('_');
    
    // Check for frequent slow queries
    if (data.count > 50 && data.avgTime > this.config.slowQueryThreshold) {
      suggestions.push({
        type: 'frequent_slow_query',
        target: pattern,
        priority: 'high',
        description: `Frequent slow query pattern (${data.count} executions, avg ${data.avgTime}ms)`,
        suggestion: 'Optimize query or add appropriate indexes',
        impact: 'high'
      });
    }
    
    return suggestions;
  }
  
  /**
   * Suggest index for query
   */
  suggestIndex(metric) {
    const filter = metric.filter;
    const sort = metric.sort;
    
    if (!filter || Object.keys(filter).length === 0) {
      return null;
    }
    
    // Extract fields from filter and sort
    const filterFields = Object.keys(filter);
    const sortFields = Object.keys(sort);
    
    // Suggest compound index
    const indexFields = [...filterFields, ...sortFields];
    const uniqueFields = [...new Set(indexFields)];
    
    if (uniqueFields.length === 0) {
      return null;
    }
    
    return {
      type: 'missing_index',
      target: metric.collection,
      priority: 'high',
      description: 'Query may benefit from additional index',
      suggestion: `Consider creating index on fields: ${uniqueFields.join(', ')}`,
      impact: 'high',
      recommendedIndex: {
        fields: uniqueFields,
        type: 'compound'
      }
    };
  }
  
  /**
   * Optimize query automatically
   */
  optimizeQuery(query, executionTime) {
    if (executionTime < this.config.slowQueryThreshold) {
      return;
    }
    
    const queryInfo = this.extractQueryInfo(query);
    
    // Add limit if missing and execution time is high
    if (this.optimizationRules.limitResults && !queryInfo.limit && executionTime > this.config.verySlowQueryThreshold) {
      query.limit(100); // Add reasonable default limit
      logger.debug('[DatabaseQueryOptimizer] Added limit to slow query');
    }
    
    // Add hint for index usage
    if (this.optimizationRules.ensureIndexes && queryInfo.filter && Object.keys(queryInfo.filter).length > 0) {
      // Query will use available indexes automatically
    }
  }
  
  /**
   * Update index usage statistics
   */
  updateIndexUsageStats() {
    // This would query MongoDB's index usage stats
    // For now, we'll track based on our query metrics
    const now = Date.now();
    const recentMetrics = Array.from(this.queryMetrics.values()).filter(
      metric => now - metric.timestamp < this.config.monitoringInterval
    );
    
    recentMetrics.forEach(metric => {
      if (metric.indexUsed) {
        const key = `${metric.collection}_${metric.indexUsed}`;
        this.indexUsageStats.set(key, (this.indexUsageStats.get(key) || 0) + 1);
      }
    });
  }
  
  /**
   * Get query optimization report
   */
  getOptimizationReport() {
    const analysis = this.analyzeQueryPatterns();
    const suggestions = Array.from(this.optimizationSuggestions.values());
    
    return {
      timestamp: new Date(),
      summary: {
        totalQueries: this.queryMetrics.size,
        slowQueries: this.slowQueries.size,
        queryPatterns: this.queryPatterns.size,
        optimizationSuggestions: suggestions.length
      },
      patterns: analysis,
      suggestions: suggestions.slice(0, 50), // Top 50 suggestions
      indexUsage: Object.fromEntries(this.indexUsageStats),
      topSlowQueries: this.getTopSlowQueries(10)
    };
  }
  
  /**
   * Get top slow queries
   */
  getTopSlowQueries(limit = 10) {
    const slowQueryMetrics = Array.from(this.queryMetrics.values())
      .filter(metric => metric.executionTime > this.config.slowQueryThreshold)
      .sort((a, b) => b.executionTime - a.executionTime)
      .slice(0, limit);
    
    return slowQueryMetrics.map(metric => ({
      collection: metric.collection,
      operation: metric.operation,
      executionTime: metric.executionTime,
      filter: this.sanitizeFilter(metric.filter),
      indexUsed: metric.indexUsed,
      timestamp: metric.timestamp
    }));
  }
  
  /**
   * Get query statistics
   */
  getQueryStats() {
    const now = Date.now();
    const recentMetrics = Array.from(this.queryMetrics.values()).filter(
      metric => now - metric.timestamp < 60 * 60 * 1000 // Last hour
    );
    
    return {
      totalQueries: recentMetrics.length,
      slowQueries: recentMetrics.filter(m => m.executionTime > this.config.slowQueryThreshold).length,
      errorQueries: recentMetrics.filter(m => m.error).length,
      averageExecutionTime: recentMetrics.reduce((sum, m) => sum + m.executionTime, 0) / recentMetrics.length || 0,
      collections: this.getCollectionStats(recentMetrics),
      topOperations: this.getTopOperations(recentMetrics)
    };
  }
  
  /**
   * Get top operations
   */
  getTopOperations(metrics) {
    const operations = new Map();
    
    metrics.forEach(metric => {
      operations.set(metric.operation, (operations.get(metric.operation) || 0) + 1);
    });
    
    return Array.from(operations.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([operation, count]) => ({ operation, count }));
  }
  
  /**
   * Sanitize filter for logging
   */
  sanitizeFilter(filter) {
    if (!filter || typeof filter !== 'object') {
      return filter;
    }
    
    const sensitiveFields = ['password', 'token', 'secret', 'key', 'auth'];
    const sanitized = { ...filter };
    
    Object.keys(sanitized).forEach(key => {
      if (sensitiveFields.some(field => key.toLowerCase().includes(field))) {
        sanitized[key] = '[REDACTED]';
      }
    });
    
    return sanitized;
  }
  
  /**
   * Cleanup old metrics
   */
  cleanupOldMetrics() {
    const now = Date.now();
    const cutoffTime = now - 24 * 60 * 60 * 1000; // 24 hours
    
    // Clean up query metrics
    for (const [id, metric] of this.queryMetrics) {
      if (metric.timestamp < cutoffTime) {
        this.queryMetrics.delete(id);
        this.slowQueries.delete(id);
      }
    }
    
    // Clean up optimization suggestions
    for (const [key, suggestion] of this.optimizationSuggestions) {
      if (now - suggestion.timestamp > cutoffTime) {
        this.optimizationSuggestions.delete(key);
      }
    }
    
    // Clean up query patterns (keep only recent activity)
    for (const [pattern, data] of this.queryPatterns) {
      data.queries = data.queries.filter(q => q.timestamp > cutoffTime);
      if (data.queries.length === 0) {
        this.queryPatterns.delete(pattern);
      }
    }
    
    logger.debug('[DatabaseQueryOptimizer] Cleanup completed');
  }
  
  /**
   * Get query execution plan
   */
  async getExecutionPlan(query) {
    try {
      return await query.explain('executionStats');
    } catch (error) {
      logger.error('[DatabaseQueryOptimizer] Error getting execution plan:', error);
      return null;
    }
  }
  
  /**
   * Create recommended index
   */
  async createRecommendedIndex(collection, indexSpec) {
    try {
      const model = mongoose.model(collection);
      await model.collection.createIndex(indexSpec.fields, {
        name: `optimized_${Date.now()}`,
        background: true
      });
      
      logger.info(`[DatabaseQueryOptimizer] Created recommended index for ${collection}:`, indexSpec);
      
      return { success: true, index: indexSpec };
    } catch (error) {
      logger.error('[DatabaseQueryOptimizer] Error creating recommended index:', error);
      return { success: false, error: error.message };
    }
  }
}

// Singleton instance
let databaseQueryOptimizerInstance = null;

/**
 * Get database query optimizer instance
 */
function getDatabaseQueryOptimizer() {
  if (!databaseQueryOptimizerInstance) {
    databaseQueryOptimizerInstance = new DatabaseQueryOptimizer();
  }
  return databaseQueryOptimizerInstance;
}

module.exports = {
  DatabaseQueryOptimizer,
  getDatabaseQueryOptimizer
};