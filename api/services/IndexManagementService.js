const mongoose = require('mongoose');
const { UniversityQuota } = require('../models/university/UniversityQuota');
const { UniversityBudget } = require('../models/university/UniversityBudget');
const { UniversityUsage } = require('../models/university/UniversityUsage');
const { Department } = require('../models/university/Department');
const { AuditLog } = require('../models/AuditLog');
const { logger } = require('~/config');

/**
 * Database Index Management Service
 * Provides utilities for managing and optimizing database indexes
 */
class IndexManagementService {
  constructor() {
    this.indexCache = new Map();
    this.lastOptimization = null;
  }

  /**
   * Get all indexes for a collection
   */
  async getIndexes(model) {
    try {
      const collection = mongoose.connection.collection(model.collection.name);
      const indexes = await collection.indexes();
      return indexes;
    } catch (error) {
      logger.error(`Error getting indexes for ${model.modelName}:`, error);
      return [];
    }
  }

  /**
   * Create an index
   */
  async createIndex(model, indexSpec, options = {}) {
    try {
      const collection = mongoose.connection.collection(model.collection.name);
      const result = await collection.createIndex(indexSpec, options);
      
      logger.info(`Created index on ${model.modelName}:`, {
        indexSpec,
        options,
        result
      });
      
      return result;
    } catch (error) {
      logger.error(`Error creating index on ${model.modelName}:`, error);
      throw error;
    }
  }

  /**
   * Drop an index
   */
  async dropIndex(model, indexName) {
    try {
      const collection = mongoose.connection.collection(model.collection.name);
      const result = await collection.dropIndex(indexName);
      
      logger.info(`Dropped index ${indexName} on ${model.modelName}:`, result);
      
      return result;
    } catch (error) {
      logger.error(`Error dropping index ${indexName} on ${model.modelName}:`, error);
      throw error;
    }
  }

  /**
   * Analyze index usage
   */
  async analyzeIndexUsage(model) {
    try {
      const collection = mongoose.connection.collection(model.collection.name);
      const stats = await collection.aggregate([
        {
          $indexStats: {}
        }
      ]).toArray();

      return stats.map(stat => ({
        name: stat.name,
        key: stat.key,
        usage: stat.ops,
        since: new Date(stat.operationSince),
        size: stat.size
      }));
    } catch (error) {
      logger.error(`Error analyzing index usage for ${model.modelName}:`, error);
      return [];
    }
  }

  /**
   * Get unused indexes
   */
  async getUnusedIndexes(model, daysThreshold = 30) {
    try {
      const stats = await this.analyzeIndexUsage(model);
      const thresholdDate = new Date();
      thresholdDate.setDate(thresholdDate.getDate() - daysThreshold);

      return stats.filter(stat => 
        stat.name !== '_id_' && // Never consider _id index as unused
        (!stat.since || stat.since < thresholdDate) &&
        stat.usage === 0
      );
    } catch (error) {
      logger.error(`Error getting unused indexes for ${model.modelName}:`, error);
      return [];
    }
  }

  /**
   * Optimize indexes based on usage patterns
   */
  async optimizeIndexes() {
    const optimizations = [];
    
    try {
      const models = [
        { model: UniversityQuota, name: 'UniversityQuota' },
        { model: UniversityBudget, name: 'UniversityBudget' },
        { model: UniversityUsage, name: 'UniversityUsage' },
        { model: Department, name: 'Department' },
        { model: AuditLog, name: 'AuditLog' }
      ];

      for (const { model, name } of models) {
        logger.info(`Analyzing indexes for ${name}...`);
        
        // Get unused indexes
        const unusedIndexes = await this.getUnusedIndexes(model);
        
        for (const index of unusedIndexes) {
          // Don't drop unique indexes or critical indexes
          if (!this.isCriticalIndex(index.name)) {
            optimizations.push({
              action: 'DROP',
              model: name,
              index: index.name,
              reason: 'Unused for 30+ days',
              usage: index.usage,
              lastUsed: index.since
            });
            
            // Commented out for safety - uncomment in production
            // await this.dropIndex(model, index.name);
          }
        }
        
        // Check for missing indexes based on query patterns
        const missingIndexes = await this.suggestMissingIndexes(model);
        
        for (const suggestion of missingIndexes) {
          optimizations.push({
            action: 'CREATE',
            model: name,
            index: suggestion.spec,
            reason: suggestion.reason,
            estimatedBenefit: suggestion.benefit
          });
          
          // Create the index
          await this.createIndex(model, suggestion.spec, suggestion.options);
        }
      }

      this.lastOptimization = new Date();
      
      logger.info('Index optimization completed:', {
        optimizations: optimizations.length,
        dropped: optimizations.filter(opt => opt.action === 'DROP').length,
        created: optimizations.filter(opt => opt.action === 'CREATE').length
      });

      return optimizations;
    } catch (error) {
      logger.error('Error during index optimization:', error);
      throw error;
    }
  }

  /**
   * Check if an index is critical
   */
  isCriticalIndex(indexName) {
    const criticalPatterns = [
      /_id_$/,
      /.*_1$/,
      /.*unique.*$/,
      /.*_1_-1$/,
      /.*search_index$/,
      /.*ttl_index$/,
      /department_1_status_1/,
      /userId_1/,
      /name_1/,
      /code_1/
    ];

    return criticalPatterns.some(pattern => pattern.test(indexName));
  }

  /**
   * Suggest missing indexes based on common query patterns
   */
  async suggestMissingIndexes(model) {
    const suggestions = [];
    const modelName = model.modelName;

    // Model-specific suggestions
    switch (modelName) {
      case 'UniversityQuota':
        suggestions.push({
          spec: { department: 1, userRole: 1, 'currentPeriod.month': 1, 'currentPeriod.year': 1 },
          options: { name: 'quota_dept_role_period_idx' },
          reason: 'Common query for department quotas by period',
          benefit: 'High'
        });
        break;
        
      case 'UniversityBudget':
        suggestions.push({
          spec: { department: 1, status: 1, 'period.start': 1, 'period.end': 1 },
          options: { name: 'budget_dept_status_period_idx' },
          reason: 'Budget status queries by department and period',
          benefit: 'High'
        });
        break;
        
      case 'UniversityUsage':
        suggestions.push({
          spec: { userId: 1, model: 1, requestTime: -1 },
          options: { name: 'usage_user_model_time_idx' },
          reason: 'User usage analysis by model',
          benefit: 'High'
        });
        suggestions.push({
          spec: { department: 1, success: 1, errorCode: 1, requestTime: -1 },
          options: { name: 'usage_dept_error_time_idx' },
          reason: 'Department error tracking',
          benefit: 'Medium'
        });
        break;
        
      case 'Department':
        suggestions.push({
          spec: { 'settings.autoEnrollment.enabled': 1, status: 1 },
          options: { name: 'dept_autoenroll_status_idx' },
          reason: 'Auto-enrollment queries',
          benefit: 'Medium'
        });
        break;
        
      case 'AuditLog':
        suggestions.push({
          spec: { severity: { $in: ['HIGH', 'CRITICAL'] }, action: 1, createdAt: -1 },
          options: { 
            name: 'audit_security_events_idx',
            partialFilterExpression: { severity: { $in: ['HIGH', 'CRITICAL'] } }
          },
          reason: 'Security event monitoring',
          benefit: 'High'
        });
        break;
    }

    return suggestions;
  }

  /**
   * Get index statistics for all collections
   */
  async getAllIndexStats() {
    const stats = {};
    
    try {
      const models = [
        { model: UniversityQuota, name: 'UniversityQuota' },
        { model: UniversityBudget, name: 'UniversityBudget' },
        { model: UniversityUsage, name: 'UniversityUsage' },
        { model: Department, name: 'Department' },
        { model: AuditLog, name: 'AuditLog' }
      ];

      for (const { model, name } of models) {
        const indexes = await this.getIndexes(model);
        const usageStats = await this.analyzeIndexUsage(model);
        const unusedIndexes = await this.getUnusedIndexes(model);
        
        stats[name] = {
          totalIndexes: indexes.length,
          indexes: indexes.map(idx => ({
            name: idx.name,
            key: idx.key,
            unique: !!idx.unique,
            sparse: !!idx.sparse,
            background: !!idx.background,
            version: idx.v
          })),
          usage: usageStats,
          unusedIndexes: unusedIndexes.length,
          collectionSize: await this.getCollectionSize(model)
        };
      }

      return stats;
    } catch (error) {
      logger.error('Error getting index statistics:', error);
      throw error;
    }
  }

  /**
   * Get collection size
   */
  async getCollectionSize(model) {
    try {
      const stats = await mongoose.connection.db.stats();
      const collectionStats = await mongoose.connection.collection(model.collection.name).stats();
      
      return {
        documents: collectionStats.count,
        size: collectionStats.size,
        storageSize: collectionStats.storageSize,
        totalIndexSize: collectionStats.totalIndexSize,
        avgObjSize: collectionStats.avgObjSize
      };
    } catch (error) {
      logger.error(`Error getting collection size for ${model.modelName}:`, error);
      return null;
    }
  }

  /**
   * Rebuild all indexes (use with caution)
   */
  async rebuildAllIndexes() {
    try {
      const models = [
        { model: UniversityQuota, name: 'UniversityQuota' },
        { model: UniversityBudget, name: 'UniversityBudget' },
        { model: UniversityUsage, name: 'UniversityUsage' },
        { model: Department, name: 'Department' },
        { model: AuditLog, name: 'AuditLog' }
      ];

      const results = [];

      for (const { model, name } of models) {
        logger.info(`Rebuilding indexes for ${name}...`);
        
        try {
          // Get existing indexes
          const existingIndexes = await this.getIndexes(model);
          
          // Drop all non-_id indexes
          for (const index of existingIndexes) {
            if (index.name !== '_id_') {
              await this.dropIndex(model, index.name);
            }
          }
          
          // Let Mongoose recreate indexes from schema
          await model.syncIndexes();
          
          results.push({
            model: name,
            status: 'success',
            indexesRebuilt: existingIndexes.length - 1
          });
          
        } catch (error) {
          results.push({
            model: name,
            status: 'error',
            error: error.message
          });
        }
      }

      return results;
    } catch (error) {
      logger.error('Error rebuilding indexes:', error);
      throw error;
    }
  }

  /**
   * Create index recommendations
   */
  async getIndexRecommendations() {
    const recommendations = [];
    
    try {
      const allStats = await this.getAllIndexStats();
      
      for (const [modelName, stats] of Object.entries(allStats)) {
        // Check for collections with high document count but few indexes
        if (stats.collectionSize && stats.collectionSize.documents > 10000 && stats.totalIndexes < 5) {
          recommendations.push({
            type: 'WARNING',
            model: modelName,
            message: `Large collection (${stats.collectionSize.documents.toLocaleString()} docs) with few indexes (${stats.totalIndexes})`,
            suggestion: 'Consider adding more indexes for better query performance'
          });
        }
        
        // Check for high percentage of unused indexes
        if (stats.totalIndexes > 0) {
          const unusedPercentage = (stats.unusedIndexes / stats.totalIndexes) * 100;
          if (unusedPercentage > 50) {
            recommendations.push({
              type: 'WARNING',
              model: modelName,
              message: `High percentage of unused indexes (${Math.round(unusedPercentage)}%)`,
              suggestion: 'Consider removing unused indexes to save storage and improve write performance'
            });
          }
        }
        
        // Check for large index size
        if (stats.collectionSize && stats.collectionSize.totalIndexSize > 100 * 1024 * 1024) { // 100MB
          recommendations.push({
            type: 'INFO',
            model: modelName,
            message: `Large index size (${this.formatBytes(stats.collectionSize.totalIndexSize)})`,
            suggestion: 'Consider optimizing indexes or using partial indexes'
          });
        }
      }

      return recommendations;
    } catch (error) {
      logger.error('Error getting index recommendations:', error);
      return [];
    }
  }

  /**
   * Format bytes for display
   */
  formatBytes(bytes) {
    if (bytes === 0) return '0 Bytes';
    
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  }
}

// Create singleton instance
const indexManagementService = new IndexManagementService();

module.exports = indexManagementService;