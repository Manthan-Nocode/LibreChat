const express = require('express');
const { requireJwtAuth } = require('../../server/middleware');
const { checkAdminOrHigher } = require('../../server/middleware/roles/university');
const rateLimitMonitor = require('../../server/services/RateLimitMonitoringService');
const { logger } = require('@librechat/data-schemas');

const router = express.Router();

// Apply authentication and admin role check to all routes
router.use(requireJwtAuth);
router.use(checkAdminOrHigher);

/**
 * GET /api/admin/rate-limits/stats
 * Get rate limiting statistics for the specified time range
 */
router.get('/stats', async (req, res) => {
  try {
    const { timeRange = '24h' } = req.query;
    
    // Validate timeRange parameter
    const validRanges = ['1h', '24h', '7d'];
    if (!validRanges.includes(timeRange)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid time range. Must be one of: 1h, 24h, 7d'
      });
    }

    const stats = await rateLimitMonitor.getStatistics(timeRange);
    
    res.json({
      success: true,
      data: stats,
      generatedAt: new Date().toISOString()
    });

  } catch (error) {
    logger.error('Failed to get rate limiting statistics:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve rate limiting statistics'
    });
  }
});

/**
 * GET /api/admin/rate-limits/alerts
 * Get recent security alerts
 */
router.get('/alerts', async (req, res) => {
  try {
    const { limit = 50 } = req.query;
    const cache = rateLimitMonitor.cache;
    
    // Get recent security alerts
    const alertKeys = await cache.keys('security_alert:*');
    const sortedKeys = alertKeys.sort().reverse().slice(0, parseInt(limit));
    
    const alerts = await Promise.all(
      sortedKeys.map(async (key) => {
        const alert = await cache.get(key);
        return {
          ...alert,
          id: key.split(':').slice(1, 3).join(':'), // Extract timestamp and type
        };
      })
    );

    res.json({
      success: true,
      data: alerts,
      total: alertKeys.length,
      retrieved: alerts.length
    });

  } catch (error) {
    logger.error('Failed to get rate limiting alerts:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve security alerts'
    });
  }
});

/**
 * GET /api/admin/rate-limits/reports
 * Get summary reports
 */
router.get('/reports', async (req, res) => {
  try {
    const { limit = 10 } = req.query;
    const cache = rateLimitMonitor.cache;
    
    // Get recent summary reports
    const reportKeys = await cache.keys('summary_report:*');
    const sortedKeys = reportKeys.sort().reverse().slice(0, parseInt(limit));
    
    const reports = await Promise.all(
      sortedKeys.map(async (key) => {
        const report = await cache.get(key);
        return {
          ...report,
          id: key.split(':')[1] // Extract timestamp
        };
      })
    );

    res.json({
      success: true,
      data: reports,
      total: reportKeys.length,
      retrieved: reports.length
    });

  } catch (error) {
    logger.error('Failed to get rate limiting reports:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve summary reports'
    });
  }
});

/**
 * POST /api/admin/rate-limits/block-ip
 * Temporarily block an IP address (emergency response)
 */
router.post('/block-ip', async (req, res) => {
  try {
    const { ipAddress, duration = 3600, reason } = req.body; // Default 1 hour block
    
    if (!ipAddress) {
      return res.status(400).json({
        success: false,
        error: 'IP address is required'
      });
    }

    // Validate IP format (basic check)
    const ipRegex = /^(?:[0-9]{1,3}\.){3}[0-9]{1,3}$/;
    if (!ipRegex.test(ipAddress)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid IP address format'
      });
    }

    const cache = rateLimitMonitor.cache;
    const blockKey = `ip_block:${ipAddress}`;
    const blockData = {
      blockedAt: new Date().toISOString(),
      blockedBy: req.user.id,
      duration,
      reason: reason || 'Manual block via admin panel',
      expiresAt: new Date(Date.now() + duration * 1000).toISOString()
    };

    await cache.set(blockKey, blockData, duration);

    // Log the manual block action
    logger.warn('IP address manually blocked:', {
      ipAddress,
      blockedBy: req.user.id,
      duration,
      reason
    });

    res.json({
      success: true,
      message: `IP ${ipAddress} blocked for ${duration} seconds`,
      blockData
    });

  } catch (error) {
    logger.error('Failed to block IP address:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to block IP address'
    });
  }
});

/**
 * DELETE /api/admin/rate-limits/unblock-ip/:ipAddress
 * Unblock an IP address
 */
router.delete('/unblock-ip/:ipAddress', async (req, res) => {
  try {
    const { ipAddress } = req.params;
    
    // Validate IP format
    const ipRegex = /^(?:[0-9]{1,3}\.){3}[0-9]{1,3}$/;
    if (!ipRegex.test(ipAddress)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid IP address format'
      });
    }

    const cache = rateLimitMonitor.cache;
    const blockKey = `ip_block:${ipAddress}`;
    
    const blockData = await cache.get(blockKey);
    if (!blockData) {
      return res.status(404).json({
        success: false,
        error: 'IP address not found in block list'
      });
    }

    await cache.del(blockKey);

    // Log the unblock action
    logger.info('IP address manually unblocked:', {
      ipAddress,
      unblockedBy: req.user.id,
      originalBlockReason: blockData.reason
    });

    res.json({
      success: true,
      message: `IP ${ipAddress} has been unblocked`,
      originalBlock: blockData
    });

  } catch (error) {
    logger.error('Failed to unblock IP address:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to unblock IP address'
    });
  }
});

/**
 * GET /api/admin/rate-limits/blocked-ips
 * Get list of currently blocked IP addresses
 */
router.get('/blocked-ips', async (req, res) => {
  try {
    const cache = rateLimitMonitor.cache;
    const blockKeys = await cache.keys('ip_block:*');
    
    const blockedIPs = await Promise.all(
      blockKeys.map(async (key) => {
        const ipAddress = key.replace('ip_block:', '');
        const blockData = await cache.get(key);
        return {
          ipAddress,
          ...blockData
        };
      })
    );

    res.json({
      success: true,
      data: blockedIPs,
      total: blockedIPs.length
    });

  } catch (error) {
    logger.error('Failed to get blocked IPs:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve blocked IP addresses'
    });
  }
});

/**
 * POST /api/admin/rate-limits/adjust-limits
 * Dynamically adjust rate limits for emergency situations
 */
router.post('/adjust-limits', async (req, res) => {
  try {
    const { 
      limitType, 
      newLimit, 
      duration = 3600, // 1 hour default
      reason 
    } = req.body;

    const validLimitTypes = [
      'login', 'register', 'message', 'file_upload', 
      'general_api', 'sensitive_ops'
    ];

    if (!validLimitTypes.includes(limitType)) {
      return res.status(400).json({
        success: false,
        error: `Invalid limit type. Must be one of: ${validLimitTypes.join(', ')}`
      });
    }

    if (!Number.isInteger(newLimit) || newLimit < 1) {
      return res.status(400).json({
        success: false,
        error: 'New limit must be a positive integer'
      });
    }

    const cache = rateLimitMonitor.cache;
    const adjustmentKey = `limit_adjustment:${limitType}`;
    const adjustmentData = {
      adjustedAt: new Date().toISOString(),
      adjustedBy: req.user.id,
      limitType,
      newLimit,
      duration,
      reason: reason || 'Emergency limit adjustment',
      expiresAt: new Date(Date.now() + duration * 1000).toISOString()
    };

    await cache.set(adjustmentKey, adjustmentData, duration);

    // Log the limit adjustment
    logger.warn('Rate limits manually adjusted:', adjustmentData);

    res.json({
      success: true,
      message: `Rate limit for ${limitType} adjusted to ${newLimit} for ${duration} seconds`,
      adjustmentData
    });

  } catch (error) {
    logger.error('Failed to adjust rate limits:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to adjust rate limits'
    });
  }
});

module.exports = router;