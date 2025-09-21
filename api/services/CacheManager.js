const NodeCache = require('node-cache');
const { logger } = require('@librechat/data-schemas');

class UniversityCacheManager {
  constructor() {
    // L1: In-memory cache for hot data
    this.memoryCache = new NodeCache({
      stdTTL: 300, // 5 minutes
      checkperiod: 60,
      useClones: false, // Performance optimization
      deleteOnExpire: true
    });

    // L2: Redis cache for distributed caching (if available)
    this.redisClient = null;
    this.redisAvailable = false;

    // Cache statistics
    this.stats = {
      memoryHits: 0,
      memoryMisses: 0,
      redisHits: 0,
      redisMisses: 0,
      sets: 0,
      deletes: 0,
      errors: 0
    };

    this.initializeRedis();
  }

  async initializeRedis() {
    try {
      if (process.env.REDIS_URL) {
        const Redis = require('redis');
        this.redisClient = Redis.createClient({
          url: process.env.REDIS_URL,
          socket: {
            reconnectStrategy: (retries) => Math.min(retries * 50, 1000)
          }
        });

        this.redisClient.on('error', (err) => {
          logger.warn('Redis connection error:', err.message);
          this.redisAvailable = false;
        });

        this.redisClient.on('ready', () => {
          logger.info('Redis cache connected');
          this.redisAvailable = true;
        });

        await this.redisClient.connect();
        this.redisAvailable = true;
      } else {
        logger.info('Redis not configured, using memory cache only');
      }
    } catch (error) {
      logger.warn('Redis initialization failed:', error.message);
      this.redisAvailable = false;
    }
  }

  // Generate cache key with namespace
  generateKey(namespace, ...parts) {
    return `university:${namespace}:${parts.join(':')}`;
  }

  // Main cache get method with fallback
  async get(key, fallbackFn, ttl = 300, options = {}) {
    const { forceRefresh = false, useMemory = true, useRedis = true } = options;

    // Check memory cache first
    if (useMemory && !forceRefresh) {
      const memoryData = this.memoryCache.get(key);
      if (memoryData !== undefined) {
        this.stats.memoryHits++;
        logger.debug(`Memory cache hit: ${key}`);
        return memoryData;
      }
    }

    // Check Redis cache
    if (useRedis && this.redisAvailable && !forceRefresh) {
      try {
        const redisData = await this.redisClient.get(key);
        if (redisData) {
          const parsedData = JSON.parse(redisData);
          this.stats.redisHits++;

          // Store in memory cache for faster subsequent access
          if (useMemory) {
            this.memoryCache.set(key, parsedData, ttl);
          }

          logger.debug(`Redis cache hit: ${key}`);
          return parsedData;
        }
      } catch (error) {
        this.stats.errors++;
        logger.warn('Redis cache get failed:', error.message);
      }
    }

    // Fallback to database/API call
    if (fallbackFn) {
      try {
        this.stats.memoryMisses++;
        if (useRedis) this.stats.redisMisses++;

        logger.debug(`Cache miss, executing fallback for: ${key}`);
        const data = await fallbackFn();

        await this.set(key, data, ttl, options);
        return data;
      } catch (error) {
        this.stats.errors++;
        logger.error(`Cache fallback failed for ${key}:`, error);
        throw error;
      }
    }

    return null;
  }

  // Main cache set method
  async set(key, data, ttl = 300, options = {}) {
    const { useMemory = true, useRedis = true } = options;

    try {
      // Set in memory cache
      if (useMemory) {
        this.memoryCache.set(key, data, ttl);
      }

      // Set in Redis cache
      if (useRedis && this.redisAvailable) {
        await this.redisClient.setEx(key, ttl, JSON.stringify(data));
      }

      this.stats.sets++;
      logger.debug(`Cache set: ${key} (TTL: ${ttl}s)`);
    } catch (error) {
      this.stats.errors++;
      logger.error(`Cache set failed for ${key}:`, error);
    }
  }

  // Delete cache key(s)
  async delete(keys) {
    const keyArray = Array.isArray(keys) ? keys : [keys];

    try {
      // Delete from memory cache
      keyArray.forEach(key => this.memoryCache.del(key));

      // Delete from Redis cache
      if (this.redisAvailable) {
        await this.redisClient.del(keyArray);
      }

      this.stats.deletes++;
      logger.debug(`Cache deleted: ${keyArray.join(', ')}`);
    } catch (error) {
      this.stats.errors++;
      logger.error('Cache delete failed:', error);
    }
  }

  // Invalidate cache by pattern
  async invalidatePattern(pattern) {
    try {
      // Invalidate memory cache
      const memoryKeys = this.memoryCache.keys().filter(key => key.includes(pattern));
      if (memoryKeys.length > 0) {
        this.memoryCache.del(memoryKeys);
        logger.debug(`Invalidated ${memoryKeys.length} memory cache keys for pattern: ${pattern}`);
      }

      // Invalidate Redis cache
      if (this.redisAvailable) {
        const redisKeys = await this.redisClient.keys(`*${pattern}*`);
        if (redisKeys.length > 0) {
          await this.redisClient.del(redisKeys);
          logger.debug(`Invalidated ${redisKeys.length} Redis cache keys for pattern: ${pattern}`);
        }
      }
    } catch (error) {
      this.stats.errors++;
      logger.error('Cache pattern invalidation failed:', error);
    }
  }

  // Get cache statistics
  getStats() {
    const memoryStats = this.memoryCache.getStats();
    const totalRequests = this.stats.memoryHits + this.stats.memoryMisses;
    const hitRate = totalRequests > 0 ? (this.stats.memoryHits / totalRequests * 100).toFixed(2) : 0;

    return {
      memory: {
        ...memoryStats,
        hits: this.stats.memoryHits,
        misses: this.stats.memoryMisses,
        hitRate: `${hitRate}%`
      },
      redis: {
        available: this.redisAvailable,
        hits: this.stats.redisHits,
        misses: this.stats.redisMisses
      },
      operations: {
        sets: this.stats.sets,
        deletes: this.stats.deletes,
        errors: this.stats.errors
      }
    };
  }

  // Clear all cache
  async clear() {
    try {
      this.memoryCache.flushAll();

      if (this.redisAvailable) {
        const keys = await this.redisClient.keys('university:*');
        if (keys.length > 0) {
          await this.redisClient.del(keys);
        }
      }

      logger.info('Cache cleared');
    } catch (error) {
      this.stats.errors++;
      logger.error('Cache clear failed:', error);
    }
  }

  // Cache warming for critical data
  async warmCache(warmupFunctions) {
    logger.info('Starting cache warmup...');

    const warmupPromises = warmupFunctions.map(async (warmupFn) => {
      try {
        await warmupFn();
        logger.debug('Cache warmup completed for function');
      } catch (error) {
        logger.warn('Cache warmup failed:', error.message);
      }
    });

    await Promise.allSettled(warmupPromises);
    logger.info('Cache warmup completed');
  }

  // Generate optimized dashboard data with caching
  async getDashboardData(timeframe, forceRefresh = false) {
    const key = this.generateKey('dashboard', timeframe);
    const ttl = 300; // 5 minutes

    return await this.get(key, async () => {
      const { UniversityUsage, UniversityBudget } = require('~/models/university');
      const { User } = require('~/db/models');

      const startDate = this.getTimeframeStartDate(timeframe);
      const endDate = new Date();

      const [
        realTimeMetrics,
        totalUsers,
        activeUsers,
        departmentUsage,
        modelUsage,
        budgetSummary
      ] = await Promise.all([
        UniversityUsage.getRealTimeMetrics(),
        User.countDocuments(),
        User.countDocuments({ lastLoginIP: { $exists: true } }),
        UniversityUsage.getDepartmentUsage('all', startDate, endDate),
        this.getModelUsage(startDate, endDate),
        UniversityBudget.getBudgetSummary(startDate, endDate)
      ]);

      return {
        timeframe,
        overview: {
          totalUsers,
          activeUsers,
          totalRequests: realTimeMetrics[0]?.totalRequests || 0,
          totalCost: realTimeMetrics[0]?.totalCost || 0,
          totalTokens: realTimeMetrics[0]?.totalTokens || 0,
          averageLatency: realTimeMetrics[0]?.averageLatency || 0,
          errorRate: realTimeMetrics[0]?.errorRate || 0,
          premiumUsagePercentage: realTimeMetrics[0]?.totalRequests ?
            ((realTimeMetrics[0]?.premiumUsage || 0) / realTimeMetrics[0].totalRequests * 100) : 0
        },
        departmentUsage,
        modelUsage,
        budgetSummary,
        cachedAt: new Date().toISOString()
      };
    }, ttl, { forceRefresh });
  }

  // Get user analytics with caching
  async getUserAnalytics(userId, days = 30) {
    const key = this.generateKey('user-analytics', userId, days);
    const ttl = 600; // 10 minutes

    return await this.get(key, async () => {
      const { UniversityUsage } = require('~/models/university');
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - days);

      const analytics = await UniversityUsage.aggregate([
        {
          $match: {
            userId: new require('mongoose').Types.ObjectId(userId),
            requestTime: { $gte: startDate }
          }
        },
        {
          $group: {
            _id: null,
            totalRequests: { $sum: 1 },
            totalCost: { $sum: '$cost.total' },
            totalTokens: { $sum: '$tokensUsed.total' },
            averageLatency: { $avg: '$latency' },
            lastActivity: { $max: '$requestTime' }
          }
        }
      ]);

      return analytics[0] || {
        totalRequests: 0,
        totalCost: 0,
        totalTokens: 0,
        averageLatency: 0,
        lastActivity: null
      };
    }, ttl);
  }

  // Get budget summary with caching
  async getBudgetSummary(department, period) {
    const key = this.generateKey('budget-summary', department, period);
    const ttl = 900; // 15 minutes

    return await this.get(key, async () => {
      const { UniversityBudget } = require('~/models/university');

      return await UniversityBudget.aggregate([
        {
          $match: {
            department: department,
            'period.start': { $lte: period.end },
            'period.end': { $gte: period.start }
          }
        },
        {
          $group: {
            _id: null,
            totalAllocated: { $sum: '$allocations.total' },
            totalSpent: { $sum: '$spent.total' },
            totalRemaining: { $sum: '$remaining.total' },
            budgetCount: { $sum: 1 }
          }
        }
      ]);
    }, ttl);
  }

  getTimeframeStartDate(timeframe) {
    const now = new Date();
    switch (timeframe) {
      case '1h':
        return new Date(now - 60 * 60 * 1000);
      case '24h':
        return new Date(now - 24 * 60 * 60 * 1000);
      case '7d':
        return new Date(now - 7 * 24 * 60 * 60 * 1000);
      case '30d':
        return new Date(now - 30 * 24 * 60 * 60 * 1000);
      default:
        return new Date(now - 24 * 60 * 60 * 1000);
    }
  }

  async getModelUsage(startDate, endDate) {
    const { UniversityUsage } = require('~/models/university');

    return await UniversityUsage.aggregate([
      {
        $match: {
          requestTime: { $gte: startDate, $lte: endDate }
        }
      },
      {
        $group: {
          _id: '$model',
          usage: { $sum: 1 },
          totalCost: { $sum: '$cost.total' },
          totalTokens: { $sum: '$tokensUsed.total' }
        }
      },
      { $sort: { usage: -1 } }
    ]);
  }
}

// Export singleton instance
module.exports = new UniversityCacheManager();