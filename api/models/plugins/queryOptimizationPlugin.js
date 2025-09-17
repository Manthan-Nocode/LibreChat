const { databaseQueryOptimizer } = require('../services/DatabaseQueryOptimizer');
const { logger } = require('@librechat/data-schemas');

/**
 * Mongoose Plugin for Query Optimization
 * Automatically monitors and optimizes database queries
 */

function queryOptimizationPlugin(schema, options = {}) {
  const { enabled = true, debug = false } = options;
  
  if (!enabled) {
    return;
  }
  
  // Track query execution times
  const originalExec = schema.query.exec;
  const originalAggregateExec = schema.aggregate.exec;
  
  // Monitor find queries
  schema.query.exec = function(op, callback) {
    const query = this;
    const startTime = Date.now();
    
    // Extract query information
    const queryInfo = {
      type: 'find',
      collection: query.mongooseCollection.name,
      filter: query.getFilter(),
      projection: query.getProjection(),
      options: query.getOptions(),
      op: op || 'exec'
    };
    
    // Execute original query
    const execPromise = originalExec.call(query, op, callback);
    
    // Handle both callback and promise styles
    if (typeof callback === 'function') {
      return execPromise;
    }
    
    return execPromise.then(result => {
      const duration = Date.now() - startTime;
      
      // Record query metrics
      databaseQueryOptimizer.recordQuery({
        ...queryInfo,
        duration,
        success: true,
        resultCount: Array.isArray(result) ? result.length : (result ? 1 : 0)
      });
      
      if (debug) {
        logger.debug(`[QueryOptimization] ${queryInfo.type} query on ${queryInfo.collection}`, {
          duration,
          filter: JSON.stringify(queryInfo.filter),
          resultCount: Array.isArray(result) ? result.length : (result ? 1 : 0)
        });
      }
      
      return result;
    }).catch(error => {
      const duration = Date.now() - startTime;
      
      // Record failed query
      databaseQueryOptimizer.recordQuery({
        ...queryInfo,
        duration,
        success: false,
        error: error.message
      });
      
      if (debug) {
        logger.debug(`[QueryOptimization] Failed ${queryInfo.type} query on ${queryInfo.collection}`, {
          duration,
          error: error.message
        });
      }
      
      throw error;
    });
  };
  
  // Monitor aggregate queries
  schema.aggregate.exec = function(op, callback) {
    const pipeline = this.pipeline();
    const startTime = Date.now();
    
    const queryInfo = {
      type: 'aggregate',
      collection: this._model.collection.name,
      pipeline: pipeline,
      op: op || 'exec'
    };
    
    // Execute original aggregation
    const execPromise = originalAggregateExec.call(this, op, callback);
    
    // Handle both callback and promise styles
    if (typeof callback === 'function') {
      return execPromise;
    }
    
    return execPromise.then(result => {
      const duration = Date.now() - startTime;
      
      // Record query metrics
      databaseQueryOptimizer.recordQuery({
        ...queryInfo,
        duration,
        success: true,
        resultCount: Array.isArray(result) ? result.length : (result ? 1 : 0)
      });
      
      if (debug) {
        logger.debug(`[QueryOptimization] ${queryInfo.type} query on ${queryInfo.collection}`, {
          duration,
          pipelineStages: pipeline.length,
          resultCount: Array.isArray(result) ? result.length : (result ? 1 : 0)
        });
      }
      
      return result;
    }).catch(error => {
      const duration = Date.now() - startTime;
      
      // Record failed query
      databaseQueryOptimizer.recordQuery({
        ...queryInfo,
        duration,
        success: false,
        error: error.message
      });
      
      if (debug) {
        logger.debug(`[QueryOptimization] Failed ${queryInfo.type} query on ${queryInfo.collection}`, {
          duration,
          error: error.message
        });
      }
      
      throw error;
    });
  };
  
  // Add optimization hints to schema
  schema.query.optimized = function() {
    const query = this;
    
    // Apply optimization suggestions
    const suggestions = databaseQueryOptimizer.analyzeQuery({
      type: 'find',
      collection: query.mongooseCollection.name,
      filter: query.getFilter()
    });
    
    // Apply suggested optimizations
    suggestions.forEach(suggestion => {
      switch (suggestion.type) {
        case 'add_index':
          // Index suggestions are handled at the database level
          logger.info(`[QueryOptimization] Index suggestion: ${suggestion.message}`);
          break;
          
        case 'use_lean':
          // Use lean queries for better performance
          if (!query._fields || Object.keys(query._fields).length === 0) {
            query.lean();
          }
          break;
          
        case 'limit_results':
          // Add reasonable limits if not specified
          if (!query.getOptions().limit && suggestion.limit) {
            query.limit(suggestion.limit);
          }
          break;
          
        case 'select_fields':
          // Project only necessary fields
          if (suggestion.fields && !query._fields) {
            query.select(suggestion.fields.join(' '));
          }
          break;
      }
    });
    
    return query;
  };
  
  // Add query hint method
  schema.query.hint = function(index) {
    return this.setOptions({ hint: index });
  };
  
  // Add explain method
  schema.query.explain = function(verbose = false) {
    const query = this;
    const explainQuery = query.setOptions({ explain: verbose ? 'executionStats' : true });
    
    return explainQuery.exec().then(result => {
      // Record explain query for analysis
      databaseQueryOptimizer.recordExplainQuery({
        collection: query.mongooseCollection.name,
        filter: query.getFilter(),
        explainResult: result
      });
      
      return result;
    });
  };
  
  // Static method for index optimization
  schema.statics.optimizeIndexes = async function() {
    return await databaseQueryOptimizer.optimizeCollectionIndexes(this.collection.name);
  };
  
  // Static method for query analysis
  schema.statics.analyzeQuery = function(filter, options = {}) {
    return databaseQueryOptimizer.analyzeQuery({
      type: 'find',
      collection: this.collection.name,
      filter,
      options
    });
  };
}

module.exports = queryOptimizationPlugin;