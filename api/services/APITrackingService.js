const { logger } = require('@librechat/data-schemas');
const APIUsageLog = require('../models/APIUsageLog');
const { UniversityHelpers } = require('../models/university');

/**
 * Universal API tracking service to log all API calls with comprehensive metrics
 */
class APITrackingService {
  /**
   * Generate a unique request ID
   */
  static generateRequestId() {
    return `req_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * Determine API category from endpoint
   */
  static categorizeEndpoint(endpoint) {
    if (endpoint.includes('/chat') || endpoint.includes('/messages')) return 'chat';
    if (endpoint.includes('/search')) return 'search';
    if (endpoint.includes('/files') || endpoint.includes('/upload') || endpoint.includes('/download')) return 'file';
    if (endpoint.includes('/speech/tts')) return 'tts';
    if (endpoint.includes('/speech/stt')) return 'stt';
    if (endpoint.includes('/mcp')) return 'mcp';
    if (endpoint.includes('/assistants')) return 'assistant';
    if (endpoint.includes('/agents')) return 'agent';
    if (endpoint.includes('/artifact')) return 'artifact';
    if (endpoint.includes('/admin') || endpoint.includes('/roles') || endpoint.includes('/user')) return 'admin';
    if (endpoint.includes('/auth') || endpoint.includes('/oauth')) return 'auth';
    return 'other';
  }

  /**
   * Calculate estimated cost based on API category and usage
   */
  static calculateEstimatedCost(category, metadata = {}) {
    switch (category) {
      case 'chat':
        if (metadata.model && metadata.tokensUsed) {
          try {
            return UniversityHelpers.calculateCost(
              metadata.model,
              metadata.tokensUsed.input || 0,
              metadata.tokensUsed.output || 0
            ).total;
          } catch (error) {
            logger.warn('[APITracking] Error calculating chat cost:', error);
            return 0;
          }
        }
        return 0;
      
      case 'tts':
        // Estimate TTS cost: ~$15 per 1M characters
        if (metadata.textLength) {
          return (metadata.textLength / 1000000) * 15;
        }
        return 0.001; // Default small cost for TTS
      
      case 'stt':
        // Estimate STT cost: ~$6 per hour of audio
        if (metadata.audioDuration) {
          return (metadata.audioDuration / 3600) * 6;
        }
        return 0.001; // Default small cost for STT
      
      case 'file':
        // File operations have minimal direct cost, mainly storage
        if (metadata.fileSize) {
          return (metadata.fileSize / (1024 * 1024 * 1024)) * 0.023; // ~$0.023 per GB/month storage
        }
        return 0;
      
      case 'search':
        // Search operations are relatively cheap
        return 0.0001;
      
      default:
        return 0;
    }
  }

  /**
   * Log API usage with comprehensive tracking
   */
  static async logAPIUsage({
    userId,
    sessionId = null,
    requestId,
    endpoint,
    method,
    responseTime,
    statusCode,
    success,
    errorMessage = null,
    tokensUsed = { input: 0, output: 0, total: 0 },
    model = null,
    fileMetadata = null,
    searchMetadata = null,
    speechMetadata = null,
    mcpMetadata = null,
    userAgent = null,
    ipAddress = null,
    requestSize = 0,
    responseSize = 0
  }) {
    try {
      const category = this.categorizeEndpoint(endpoint);
      const estimatedCost = this.calculateEstimatedCost(category, {
        model,
        tokensUsed,
        textLength: speechMetadata?.textLength,
        audioDuration: speechMetadata?.audioDuration,
        fileSize: fileMetadata?.fileSize
      });

      // Get user context for department and role
      let department = null;
      let userRole = null;
      let modelTier = null;

      if (userId) {
        try {
          const User = require('../models/User');
          const user = await User.findById(userId);
          if (user) {
            department = user.department || UniversityHelpers.getDepartmentFromEmail(user.email);
            userRole = UniversityHelpers.mapUserRole(user.role);
          }
        } catch (error) {
          logger.warn('[APITracking] Error fetching user context:', error);
        }
      }

      if (model) {
        modelTier = UniversityHelpers.getModelTier(model);
      }

      const logEntry = new APIUsageLog({
        userId,
        sessionId,
        requestId,
        endpoint,
        method,
        apiCategory: category,
        responseTime,
        statusCode,
        success,
        errorMessage,
        tokensUsed,
        estimatedCost,
        model,
        modelTier,
        department,
        userRole,
        fileMetadata,
        searchMetadata,
        speechMetadata,
        mcpMetadata,
        userAgent,
        ipAddress,
        requestSize,
        responseSize
      });

      await logEntry.save();

      // If this is a university user and involves cost, also track in university system
      if (userRole && estimatedCost > 0 && category === 'chat') {
        try {
          await UniversityHelpers.trackUsage(
            userId,
            `api_${requestId}`, // Use requestId as conversationId
            requestId, // Use requestId as messageId
            model,
            tokensUsed.input || 0,
            tokensUsed.output || 0,
            success,
            success ? null : errorMessage
          );
        } catch (error) {
          logger.warn('[APITracking] Error tracking university usage:', error);
        }
      }

    } catch (error) {
      logger.error('[APITracking] Error logging API usage:', error);
      // Don't throw error to avoid disrupting the main API flow
    }
  }

  /**
   * Track search operations specifically
   */
  static async trackSearchOperation(userId, query, resultsCount, responseTime, searchType = 'meilisearch') {
    const requestId = this.generateRequestId();
    
    await this.logAPIUsage({
      userId,
      requestId,
      endpoint: '/api/search',
      method: 'GET',
      responseTime,
      statusCode: 200,
      success: true,
      searchMetadata: {
        query: query?.substring(0, 200), // Limit query length for storage
        resultsCount,
        searchType,
        indexUsed: 'conversations'
      }
    });
  }

  /**
   * Track file operations specifically
   */
  static async trackFileOperation(userId, operation, filename, fileSize, fileType, processingTime, success = true) {
    const requestId = this.generateRequestId();
    
    await this.logAPIUsage({
      userId,
      requestId,
      endpoint: `/api/files/${operation}`,
      method: operation === 'upload' ? 'POST' : operation === 'download' ? 'GET' : 'DELETE',
      responseTime: processingTime,
      statusCode: success ? 200 : 500,
      success,
      fileMetadata: {
        filename,
        fileSize,
        fileType,
        processingTime,
        operation
      }
    });
  }

  /**
   * Track speech operations specifically
   */
  static async trackSpeechOperation(userId, operationType, metadata, processingTime, success = true) {
    const requestId = this.generateRequestId();
    
    await this.logAPIUsage({
      userId,
      requestId,
      endpoint: `/api/files/speech/${operationType}`,
      method: 'POST',
      responseTime: processingTime,
      statusCode: success ? 200 : 500,
      success,
      speechMetadata: {
        operationType,
        ...metadata
      }
    });
  }

  /**
   * Track MCP operations specifically
   */
  static async trackMCPOperation(userId, serverName, operationType, responseTime, success = true, errorMessage = null) {
    const requestId = this.generateRequestId();
    
    await this.logAPIUsage({
      userId,
      requestId,
      endpoint: `/api/mcp/${serverName}/${operationType}`,
      method: 'POST',
      responseTime,
      statusCode: success ? 200 : 500,
      success,
      errorMessage,
      mcpMetadata: {
        serverName,
        operationType,
        connectionStatus: success ? 'connected' : 'failed'
      }
    });
  }

  /**
   * Get analytics for admin dashboard
   */
  static async getAnalytics(startDate, endDate, filters = {}) {
    try {
      const [
        categoryUsage,
        topUsers,
        departmentUsage,
        modelUsage,
        hourlyUsage
      ] = await Promise.all([
        APIUsageLog.getUsageByCategory(startDate, endDate, filters),
        APIUsageLog.getTopUsers(startDate, endDate, 20),
        APIUsageLog.getDepartmentUsage(startDate, endDate),
        APIUsageLog.getModelUsage(startDate, endDate),
        APIUsageLog.getHourlyUsage(startDate, endDate)
      ]);

      return {
        categoryUsage,
        topUsers,
        departmentUsage,
        modelUsage,
        hourlyUsage,
        summary: {
          totalRequests: categoryUsage.reduce((sum, cat) => sum + cat.totalRequests, 0),
          totalCost: categoryUsage.reduce((sum, cat) => sum + cat.totalCost, 0),
          avgResponseTime: categoryUsage.reduce((sum, cat) => sum + cat.avgResponseTime, 0) / categoryUsage.length,
          successRate: categoryUsage.reduce((sum, cat) => sum + (cat.successfulRequests / cat.totalRequests), 0) / categoryUsage.length
        }
      };
    } catch (error) {
      logger.error('[APITracking] Error getting analytics:', error);
      throw error;
    }
  }

  /**
   * Get real-time usage statistics
   */
  static async getRealTimeStats() {
    const now = new Date();
    const oneHourAgo = new Date(now - 60 * 60 * 1000);
    
    try {
      const stats = await APIUsageLog.aggregate([
        { $match: { createdAt: { $gte: oneHourAgo } } },
        {
          $group: {
            _id: null,
            totalRequests: { $sum: 1 },
            errorCount: { $sum: { $cond: ['$success', 0, 1] } },
            avgResponseTime: { $avg: '$responseTime' },
            totalCost: { $sum: '$estimatedCost' }
          }
        }
      ]);

      return stats[0] || {
        totalRequests: 0,
        errorCount: 0,
        avgResponseTime: 0,
        totalCost: 0
      };
    } catch (error) {
      logger.error('[APITracking] Error getting real-time stats:', error);
      return { totalRequests: 0, errorCount: 0, avgResponseTime: 0, totalCost: 0 };
    }
  }

  /**
   * Log security events for monitoring and alerting
   */
  static async logSecurityEvent(event) {
    try {
      const securityLog = new APIUsageLog({
        requestId: event.id,
        endpoint: event.endpoint || '/security/event',
        method: 'SECURITY_EVENT',
        responseTime: 0,
        statusCode: 200,
        success: true,
        userId: event.userId,
        ipAddress: event.ip,
        userAgent: event.userAgent,
        category: 'security',
        estimatedCost: 0,
        metadata: {
          eventType: event.type,
          severity: event.severity,
          indicators: event.metadata?.indicators || [],
          timestamp: event.timestamp
        }
      });

      await securityLog.save();
      logger.info(`[SecurityEvent] ${event.type} logged for ${event.ip}`, {
        eventId: event.id,
        type: event.type,
        severity: event.severity
      });
    } catch (error) {
      logger.error('[APITracking] Error logging security event:', error);
    }
  }
}

module.exports = APITrackingService;