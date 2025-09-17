const { logger } = require('~/config');
const AuditService = require('../services/AuditService');

/**
 * Rate Limiting and Quota Management Service
 * Provides configurable rate limiting and quota enforcement
 */
class RateLimitingService {
  constructor() {
    this.rateLimits = new Map();
    this.quotas = new Map();
    this.counters = new Map();
    
    this.initializeDefaultLimits();
  }

  /**
   * Initialize default rate limits and quotas
   */
  initializeDefaultLimits() {
    // API rate limits by endpoint type
    this.setRateLimit('api', {
      windowMs: 60000, // 1 minute
      max: 100,
      message: 'Too many API requests'
    });

    this.setRateLimit('auth', {
      windowMs: 900000, // 15 minutes
      max: 5,
      message: 'Too many authentication attempts'
    });

    this.setRateLimit('search', {
      windowMs: 60000, // 1 minute
      max: 30,
      message: 'Too many search requests'
    });

    this.setRateLimit('file', {
      windowMs: 60000, // 1 minute
      max: 20,
      message: 'Too many file operations'
    });

    this.setRateLimit('chat', {
      windowMs: 60000, // 1 minute
      max: 1000,
      message: 'Too many chat requests'
    });

    // User role-based quotas
    this.setQuota('student', {
      dailyRequests: 1000,
      dailyTokens: 50000,
      concurrentRequests: 5,
      maxFileSize: 10485760 // 10MB
    });

    this.setQuota('faculty', {
      dailyRequests: 5000,
      dailyTokens: 250000,
      concurrentRequests: 10,
      maxFileSize: 52428800 // 50MB
    });

    this.setQuota('admin', {
      dailyRequests: 10000,
      dailyTokens: 1000000,
      concurrentRequests: 20,
      maxFileSize: 104857600 // 100MB
    });

    // Department quotas
    this.setQuota('department', {
      dailyRequests: 50000,
      dailyTokens: 5000000,
      concurrentRequests: 50,
      maxFileSize: 524288000 // 500MB
    });
  }

  /**
   * Set rate limit for endpoint type
   */
  setRateLimit(type, config) {
    this.rateLimits.set(type, {
      ...config,
      type,
      enabled: true
    });
  }

  /**
   * Set quota for user role
   */
  setQuota(role, config) {
    this.quotas.set(role, {
      ...config,
      role,
      enabled: true
    });
  }

  /**
   * Check rate limit for request
   */
  async checkRateLimit(key, type) {
    const limit = this.rateLimits.get(type);
    if (!limit || !limit.enabled) {
      return { allowed: true };
    }

    const now = Date.now();
    const windowStart = now - limit.windowMs;
    
    // Get or create counter
    let counter = this.counters.get(key);
    if (!counter || counter.resetTime.getTime() < now) {
      counter = {
        count: 0,
        resetTime: new Date(now + limit.windowMs),
        windowStart
      };
      this.counters.set(key, counter);
    }

    // Check if limit exceeded
    if (counter.count >= limit.max) {
      const timeToReset = Math.ceil((counter.resetTime.getTime() - now) / 1000);
      
      logger.warn('[RateLimitingService] Rate limit exceeded:', {
        key,
        type,
        count: counter.count,
        max: limit.max,
        timeToReset
      });

      return {
        allowed: false,
        limit: limit.max,
        remaining: 0,
        resetTime: counter.resetTime,
        timeToReset,
        message: limit.message
      };
    }

    // Increment counter
    counter.count++;

    return {
      allowed: true,
      limit: limit.max,
      remaining: limit.max - counter.count,
      resetTime: counter.resetTime,
      timeToReset: Math.ceil((counter.resetTime.getTime() - now) / 1000)
    };
  }

  /**
   * Check quota for user
   */
  async checkQuota(userId, role, operation = 'default') {
    const quota = this.quotas.get(role);
    if (!quota || !quota.enabled) {
      return { allowed: true };
    }

    const now = Date.now();
    const dayStart = new Date(now);
    dayStart.setHours(0, 0, 0, 0);

    // Get user quota usage
    const usageKey = `quota:${userId}:${dayStart.toISOString()}`;
    let usage = this.counters.get(usageKey);
    
    if (!usage) {
      usage = {
        requests: 0,
        tokens: 0,
        concurrent: 0,
        dayStart
      };
      this.counters.set(usageKey, usage);
    }

    // Check specific limits based on operation
    let limitExceeded = false;
    let limitType = '';
    let currentUsage = 0;
    let maxLimit = 0;

    switch (operation) {
      case 'request':
        if (usage.requests >= quota.dailyRequests) {
          limitExceeded = true;
          limitType = 'dailyRequests';
          currentUsage = usage.requests;
          maxLimit = quota.dailyRequests;
        }
        break;
      
      case 'token':
        if (usage.tokens >= quota.dailyTokens) {
          limitExceeded = true;
          limitType = 'dailyTokens';
          currentUsage = usage.tokens;
          maxLimit = quota.dailyTokens;
        }
        break;
      
      case 'concurrent':
        if (usage.concurrent >= quota.concurrentRequests) {
          limitExceeded = true;
          limitType = 'concurrentRequests';
          currentUsage = usage.concurrent;
          maxLimit = quota.concurrentRequests;
        }
        break;
    }

    if (limitExceeded) {
      logger.warn('[RateLimitingService] Quota exceeded:', {
        userId,
        role,
        limitType,
        currentUsage,
        maxLimit
      });

      return {
        allowed: false,
        limitType,
        currentUsage,
        maxLimit,
        message: `${limitType} quota exceeded`
      };
    }

    return {
      allowed: true,
      quota,
      usage
    };
  }

  /**
   * Record quota usage
   */
  async recordQuotaUsage(userId, role, usageData) {
    const now = Date.now();
    const dayStart = new Date(now);
    dayStart.setHours(0, 0, 0, 0);

    const usageKey = `quota:${userId}:${dayStart.toISOString()}`;
    let usage = this.counters.get(usageKey);
    
    if (!usage) {
      usage = {
        requests: 0,
        tokens: 0,
        concurrent: 0,
        dayStart
      };
      this.counters.set(usageKey, usage);
    }

    // Update usage
    if (usageData.requests) {
      usage.requests += usageData.requests;
    }
    if (usageData.tokens) {
      usage.tokens += usageData.tokens;
    }
    if (usageData.concurrent) {
      usage.concurrent += usageData.concurrent;
    }

    // Check for quota threshold alerts
    await this.checkQuotaThresholds(userId, role, usage);

    return usage;
  }

  /**
   * Check quota thresholds and send alerts
   */
  async checkQuotaThresholds(userId, role, usage) {
    const quota = this.quotas.get(role);
    if (!quota) return;

    const thresholds = [0.8, 0.9, 0.95]; // 80%, 90%, 95%

    for (const threshold of thresholds) {
      const requestThreshold = quota.dailyRequests * threshold;
      const tokenThreshold = quota.dailyTokens * threshold;

      if (usage.requests >= requestThreshold && !usage[`alerted_${threshold}_requests`]) {
        await this.sendQuotaAlert(userId, role, 'requests', usage.requests, quota.dailyRequests, threshold);
        usage[`alerted_${threshold}_requests`] = true;
      }

      if (usage.tokens >= tokenThreshold && !usage[`alerted_${threshold}_tokens`]) {
        await this.sendQuotaAlert(userId, role, 'tokens', usage.tokens, quota.dailyTokens, threshold);
        usage[`alerted_${threshold}_tokens`] = true;
      }
    }
  }

  /**
   * Send quota alert
   */
  async sendQuotaAlert(userId, role, type, usage, limit, threshold) {
    const message = `Quota threshold reached: ${role} ${type} usage at ${Math.round((usage / limit) * 100)}%`;

    await AuditService.logAction({
      userId: 'system',
      userEmail: 'system',
      userRole: 'system',
      action: 'QUOTA_ALERT',
      resourceType: 'USER',
      description: message,
      ipAddress: 'system',
      result: 'ALERT',
      severity: 'MEDIUM',
      metadata: {
        targetUserId: userId,
        role,
        type,
        usage,
        limit,
        threshold
      }
    });

    logger.warn('[RateLimitingService] Quota alert:', message);
  }

  /**
   * Get rate limit status
   */
  getRateLimitStatus(key, type) {
    const counter = this.counters.get(key);
    const limit = this.rateLimits.get(type);
    
    if (!counter || !limit) {
      return { status: 'no_limit' };
    }

    const now = Date.now();
    const timeToReset = Math.max(0, Math.ceil((counter.resetTime.getTime() - now) / 1000));

    return {
      type,
      count: counter.count,
      limit: limit.max,
      remaining: Math.max(0, limit.max - counter.count),
      resetTime: counter.resetTime,
      timeToReset,
      status: counter.count >= limit.max ? 'exceeded' : 'active'
    };
  }

  /**
   * Get quota status
   */
  getQuotaStatus(userId, role) {
    const now = Date.now();
    const dayStart = new Date(now);
    dayStart.setHours(0, 0, 0, 0);

    const usageKey = `quota:${userId}:${dayStart.toISOString()}`;
    const usage = this.counters.get(usageKey) || {
      requests: 0,
      tokens: 0,
      concurrent: 0
    };

    const quota = this.quotas.get(role);

    if (!quota) {
      return { status: 'no_quota' };
    }

    return {
      role,
      usage: {
        requests: usage.requests,
        tokens: usage.tokens,
        concurrent: usage.concurrent
      },
      limits: {
        dailyRequests: quota.dailyRequests,
        dailyTokens: quota.dailyTokens,
        concurrentRequests: quota.concurrentRequests,
        maxFileSize: quota.maxFileSize
      },
      remaining: {
        requests: Math.max(0, quota.dailyRequests - usage.requests),
        tokens: Math.max(0, quota.dailyTokens - usage.tokens),
        concurrent: Math.max(0, quota.concurrentRequests - usage.concurrent)
      },
      percentages: {
        requests: Math.round((usage.requests / quota.dailyRequests) * 100),
        tokens: Math.round((usage.tokens / quota.dailyTokens) * 100),
        concurrent: Math.round((usage.concurrent / quota.concurrentRequests) * 100)
      },
      status: 'active'
    };
  }

  /**
   * Reset rate limit counter
   */
  resetRateLimit(key) {
    this.counters.delete(key);
    logger.info('[RateLimitingService] Rate limit reset for:', key);
  }

  /**
   * Reset quota usage for user
   */
  resetQuota(userId) {
    const keysToDelete = [];
    
    for (const [key] of this.counters.entries()) {
      if (key.startsWith(`quota:${userId}:`)) {
        keysToDelete.push(key);
      }
    }
    
    keysToDelete.forEach(key => {
      this.counters.delete(key);
    });
    
    logger.info('[RateLimitingService] Quota reset for user:', userId);
  }

  /**
   * Clear expired counters
   */
  clearExpiredCounters() {
    const now = Date.now();
    const keysToDelete = [];

    for (const [key, counter] of this.counters.entries()) {
      if (counter.resetTime && counter.resetTime.getTime() < now) {
        keysToDelete.push(key);
      }
    }

    keysToDelete.forEach(key => {
      this.counters.delete(key);
    });

    if (keysToDelete.length > 0) {
      logger.info(`[RateLimitingService] Cleared ${keysToDelete.length} expired counters`);
    }
  }

  /**
   * Get rate limiting statistics
   */
  getStatistics() {
    const stats = {
      totalRateLimits: this.rateLimits.size,
      totalQuotas: this.quotas.size,
      activeCounters: this.counters.size,
      rateLimits: Array.from(this.rateLimits.values()).map(limit => ({
        type: limit.type,
        max: limit.max,
        windowMs: limit.windowMs,
        enabled: limit.enabled
      })),
      quotas: Array.from(this.quotas.values()).map(quota => ({
        role: quota.role,
        dailyRequests: quota.dailyRequests,
        dailyTokens: quota.dailyTokens,
        concurrentRequests: quota.concurrentRequests,
        enabled: quota.enabled
      }))
    };

    return stats;
  }

  /**
   * Export rate limiting data
   */
  exportData() {
    return {
      rateLimits: Array.from(this.rateLimits.entries()),
      quotas: Array.from(this.quotas.entries()),
      counters: Array.from(this.counters.entries()),
      statistics: this.getStatistics(),
      exportedAt: new Date().toISOString()
    };
  }
}

// Create singleton instance
const rateLimitingService = new RateLimitingService();

module.exports = rateLimitingService;