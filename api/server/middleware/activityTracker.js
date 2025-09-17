const { logger } = require('@librechat/data-schemas');
const { UniversityUsage } = require('../../models/university');

/**
 * Comprehensive activity tracking middleware for deep admin-user integration
 * Tracks all user activities and files them in compliance logs with real-time admin visibility
 */

class ActivityTracker {
  constructor(realTimeSyncManager) {
    this.syncManager = realTimeSyncManager;
    this.activityBuffer = new Map(); // Buffer activities for batch processing
    this.complianceCategories = {
      'API_CALL': 'API Usage',
      'LOGIN': 'Authentication',
      'LOGOUT': 'Authentication', 
      'MESSAGE_SEND': 'Chat Activity',
      'FILE_UPLOAD': 'File Operations',
      'MODEL_SWITCH': 'Configuration',
      'BUDGET_CONSUMPTION': 'Financial',
      'PERMISSION_CHECK': 'Security',
      'ADMIN_ACTION': 'Administrative',
      'DATA_EXPORT': 'Data Operations',
      'SETTINGS_CHANGE': 'Configuration'
    };
  }

  // Main middleware function that tracks all activities
  trackActivity() {
    return async (req, res, next) => {
      const startTime = Date.now();
      const userId = req.user?.id || req.user?._id;
      const userEmail = req.user?.email;
      const userRole = req.user?.role;
      const departmentId = req.user?.departmentId;
      
      // Skip tracking for health checks and static assets
      if (this.shouldSkipTracking(req.path)) {
        return next();
      }

      // Capture original response methods
      const originalJson = res.json;
      const originalSend = res.send;
      
      let responseData = null;
      let responseSize = 0;

      // Override response methods to capture response data
      res.json = function(data) {
        responseData = data;
        responseSize = JSON.stringify(data).length;
        return originalJson.call(this, data);
      };

      res.send = function(data) {
        if (typeof data === 'string') {
          responseSize = data.length;
          responseData = data.substring(0, 1000); // First 1000 chars for logging
        }
        return originalSend.call(this, data);
      };

      // Continue with request processing
      next();

      // Track activity after response is sent
      res.on('finish', () => {
        this.logActivity({
          userId,
          userEmail,
          userRole,
          departmentId,
          method: req.method,
          path: req.path,
          query: req.query,
          body: this.sanitizeBody(req.body),
          statusCode: res.statusCode,
          responseSize,
          duration: Date.now() - startTime,
          userAgent: req.get('User-Agent'),
          ipAddress: req.ip,
          timestamp: new Date()
        });
      });
    };
  }

  // Determine activity type from request
  getActivityType(method, path, body) {
    if (path.includes('/api/auth/login')) return 'LOGIN';
    if (path.includes('/api/auth/logout')) return 'LOGOUT';
    if (path.includes('/api/ask/') || path.includes('/api/messages')) return 'MESSAGE_SEND';
    if (path.includes('/api/files/')) return 'FILE_UPLOAD';
    if (path.includes('/api/models/')) return 'MODEL_SWITCH';
    if (path.includes('/api/university/admin/')) return 'ADMIN_ACTION';
    if (path.includes('/api/export/')) return 'DATA_EXPORT';
    if (path.includes('/api/user/') && method === 'PUT') return 'SETTINGS_CHANGE';
    if (path.includes('/api/')) return 'API_CALL';
    
    return 'API_CALL';
  }

  // Log activity with real-time admin notification
  async logActivity(activityData) {
    try {
      const activityType = this.getActivityType(activityData.method, activityData.path, activityData.body);
      const category = this.complianceCategories[activityType] || 'General';

      const enrichedActivity = {
        ...activityData,
        activityType,
        category,
        riskLevel: this.calculateRiskLevel(activityType, activityData),
        complianceFlags: this.checkComplianceFlags(activityType, activityData)
      };

      // Store in database
      await this.storeActivity(enrichedActivity);

      // Real-time notification to admins if high risk or flagged
      if (enrichedActivity.riskLevel >= 3 || enrichedActivity.complianceFlags.length > 0) {
        this.notifyAdminsRealTime(enrichedActivity);
      }

      // Track budget consumption for API calls
      if (activityType === 'MESSAGE_SEND' || activityType === 'API_CALL') {
        await this.trackBudgetConsumption(enrichedActivity);
      }

      // Send to real-time sync manager for admin dashboard
      if (this.syncManager) {
        this.syncManager.trackUserActivity(
          activityData.userId, 
          activityType, 
          enrichedActivity
        );
      }

    } catch (error) {
      logger.error('❌ Failed to log activity:', error);
    }
  }

  // Store activity in database
  async storeActivity(activity) {
    try {
      // This would integrate with your activity logging model
      // For now, we'll use the UniversityUsage model and extend it
      
      if (activity.userId) {
        const usage = new UniversityUsage({
          userId: activity.userId,
          requestType: activity.activityType,
          endpoint: activity.path,
          method: activity.method,
          statusCode: activity.statusCode,
          responseTime: activity.duration,
          metadata: {
            category: activity.category,
            riskLevel: activity.riskLevel,
            complianceFlags: activity.complianceFlags,
            userAgent: activity.userAgent,
            ipAddress: activity.ipAddress,
            responseSize: activity.responseSize
          },
          departmentId: activity.departmentId,
          timestamp: activity.timestamp
        });

        await usage.save();
      }
    } catch (error) {
      logger.error('❌ Failed to store activity in database:', error);
    }
  }

  // Calculate risk level (1-5 scale)
  calculateRiskLevel(activityType, activityData) {
    let riskLevel = 1;

    // High-risk activities
    if (activityType === 'ADMIN_ACTION') riskLevel = 4;
    if (activityType === 'DATA_EXPORT') riskLevel = 4;
    if (activityType === 'PERMISSION_CHECK') riskLevel = 2;

    // Failed requests are higher risk
    if (activityData.statusCode >= 400) riskLevel += 1;

    // Multiple rapid requests from same user
    if (this.detectRapidRequests(activityData.userId)) riskLevel += 1;

    // Unusual hours (outside 6 AM - 10 PM)
    const hour = new Date(activityData.timestamp).getHours();
    if (hour < 6 || hour > 22) riskLevel += 1;

    return Math.min(riskLevel, 5);
  }

  // Check for compliance flags
  checkComplianceFlags(activityType, activityData) {
    const flags = [];

    // Failed authentication attempts
    if (activityType === 'LOGIN' && activityData.statusCode >= 400) {
      flags.push('FAILED_AUTH_ATTEMPT');
    }

    // Large data export
    if (activityType === 'DATA_EXPORT' && activityData.responseSize > 10000000) {
      flags.push('LARGE_DATA_EXPORT');
    }

    // Admin action outside business hours
    if (activityType === 'ADMIN_ACTION') {
      const hour = new Date(activityData.timestamp).getHours();
      if (hour < 8 || hour > 18) {
        flags.push('ADMIN_ACTION_OFF_HOURS');
      }
    }

    // Multiple rapid API calls
    if (this.detectRapidRequests(activityData.userId)) {
      flags.push('RAPID_API_USAGE');
    }

    // Unusual user agent
    if (this.isUnusualUserAgent(activityData.userAgent)) {
      flags.push('UNUSUAL_USER_AGENT');
    }

    return flags;
  }

  // Real-time notification to admins for flagged activities
  notifyAdminsRealTime(activity) {
    if (this.syncManager) {
      const alertData = {
        type: 'compliance-alert',
        activity,
        severity: activity.riskLevel >= 4 ? 'HIGH' : 'MEDIUM',
        timestamp: Date.now()
      };

      this.syncManager.io.to('admin-room').emit('compliance-alert', alertData);
      logger.warn(`⚠️ Compliance alert: ${activity.activityType} by user ${activity.userId}`);
    }
  }

  // Track budget consumption in real-time
  async trackBudgetConsumption(activity) {
    try {
      if (!activity.userId) return;

      // Estimate cost based on activity type and response size
      const estimatedCost = this.estimateActivityCost(activity);
      
      if (estimatedCost > 0) {
        // Send real-time budget update
        if (this.syncManager) {
          this.syncManager.handleBudgetUpdate({
            userId: activity.userId,
            costIncurred: estimatedCost,
            activityType: activity.activityType,
            timestamp: Date.now()
          });
        }
      }
    } catch (error) {
      logger.error('❌ Failed to track budget consumption:', error);
    }
  }

  // Estimate cost of activity (simplified logic)
  estimateActivityCost(activity) {
    const baseCosts = {
      'MESSAGE_SEND': 0.001, // $0.001 per message
      'API_CALL': 0.0001,    // $0.0001 per API call
      'FILE_UPLOAD': 0.0001, // $0.0001 per MB
      'DATA_EXPORT': 0.001   // $0.001 per export
    };

    const baseCost = baseCosts[activity.activityType] || 0;
    
    // Scale by response size for data-intensive operations
    if (activity.responseSize > 1000) {
      return baseCost * (activity.responseSize / 1000);
    }
    
    return baseCost;
  }

  // Detect rapid requests from same user
  detectRapidRequests(userId) {
    if (!userId) return false;
    
    const now = Date.now();
    const userActivities = this.activityBuffer.get(userId) || [];
    
    // Count activities in last minute
    const recentActivities = userActivities.filter(time => now - time < 60000);
    
    // Update buffer
    recentActivities.push(now);
    this.activityBuffer.set(userId, recentActivities.slice(-10)); // Keep last 10
    
    // Flag if more than 10 requests per minute
    return recentActivities.length > 10;
  }

  // Check for unusual user agents
  isUnusualUserAgent(userAgent) {
    if (!userAgent) return true;
    
    const normalAgents = [
      'Mozilla', 'Chrome', 'Safari', 'Firefox', 'Edge'
    ];
    
    return !normalAgents.some(agent => userAgent.includes(agent));
  }

  // Sanitize request body for logging
  sanitizeBody(body) {
    if (!body) return null;
    
    const sensitiveFields = ['password', 'token', 'apiKey', 'secret'];
    const sanitized = { ...body };
    
    sensitiveFields.forEach(field => {
      if (sanitized[field]) {
        sanitized[field] = '[REDACTED]';
      }
    });
    
    // Limit size for storage
    const bodyString = JSON.stringify(sanitized);
    return bodyString.length > 5000 ? bodyString.substring(0, 5000) + '...' : sanitized;
  }

  // Skip tracking for certain paths
  shouldSkipTracking(path) {
    const skipPaths = [
      '/health',
      '/favicon.ico', 
      '/assets/',
      '/static/',
      '/ping'
    ];
    
    return skipPaths.some(skip => path.includes(skip));
  }

  // Get activity summary for admin dashboard
  async getActivitySummary(timeRange = '24h') {
    try {
      const timeLimit = this.getTimeLimit(timeRange);
      
      // This would query your activity database
      const activities = await UniversityUsage.find({
        timestamp: { $gte: timeLimit }
      });

      const summary = {
        totalActivities: activities.length,
        byCategory: {},
        byRiskLevel: {},
        complianceFlags: {},
        topUsers: {},
        timeRange
      };

      activities.forEach(activity => {
        const category = activity.metadata?.category || 'Unknown';
        const riskLevel = activity.metadata?.riskLevel || 1;
        const flags = activity.metadata?.complianceFlags || [];
        
        summary.byCategory[category] = (summary.byCategory[category] || 0) + 1;
        summary.byRiskLevel[riskLevel] = (summary.byRiskLevel[riskLevel] || 0) + 1;
        summary.topUsers[activity.userId] = (summary.topUsers[activity.userId] || 0) + 1;
        
        flags.forEach(flag => {
          summary.complianceFlags[flag] = (summary.complianceFlags[flag] || 0) + 1;
        });
      });

      return summary;
    } catch (error) {
      logger.error('❌ Failed to get activity summary:', error);
      return {};
    }
  }

  getTimeLimit(timeRange) {
    const now = new Date();
    switch (timeRange) {
      case '1h': return new Date(now - 60 * 60 * 1000);
      case '24h': return new Date(now - 24 * 60 * 60 * 1000);
      case '7d': return new Date(now - 7 * 24 * 60 * 60 * 1000);
      case '30d': return new Date(now - 30 * 24 * 60 * 60 * 1000);
      default: return new Date(now - 24 * 60 * 60 * 1000);
    }
  }
}

module.exports = ActivityTracker;