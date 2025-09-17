const express = require('express');
const { logger } = require('@librechat/data-schemas');
const { authenticateRequest, requireUniversityAdmin, requireRole } = require('../../server/middleware');
const { checkRoleOrHigher } = require('~/server/middleware/roles/university');
const { getRoomSecurityService } = require('../../services/RoomSecurityService');
const { getWebSocketSecurityService } = require('../../services/WebSocketSecurityService');

const router = express.Router();

/**
 * Get room security statistics
 * GET /api/university/room-security/stats
 */
router.get('/stats', authenticateRequest, requireRole(['UNIVERSITY_ADMIN']), async (req, res) => {
  try {
    const roomSecurityService = getRoomSecurityService();
    const stats = roomSecurityService.getRoomStats();
    
    res.json({
      success: true,
      data: stats,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    logger.error('[RoomSecurityAPI] Error getting room stats:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get room statistics'
    });
  }
});

/**
 * Get detailed room information
 * GET /api/university/room-security/room/:roomName
 */
router.get('/room/:roomName', authenticateRequest, async (req, res) => {
  try {
    const { roomName } = req.params;
    const user = req.user;
    
    const roomSecurityService = getRoomSecurityService();
    
    // Check if user has permission to view room info
    const permission = roomSecurityService.checkRoomPermission(user, roomName, 'view');
    if (!permission.hasPermission) {
      return res.status(403).json({
        success: false,
        error: permission.reason
      });
    }
    
    const roomInfo = roomSecurityService.getRoomInfo(roomName);
    if (!roomInfo) {
      return res.status(404).json({
        success: false,
        error: 'Room not found'
      });
    }
    
    res.json({
      success: true,
      data: roomInfo,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    logger.error('[RoomSecurityAPI] Error getting room info:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get room information'
    });
  }
});

/**
 * Blacklist a room
 * POST /api/university/room-security/blacklist
 */
router.post('/blacklist', authenticateRequest, requireRole(['UNIVERSITY_ADMIN']), async (req, res) => {
  try {
    const { roomName, reason } = req.body;
    
    if (!roomName) {
      return res.status(400).json({
        success: false,
        error: 'Room name is required'
      });
    }
    
    const roomSecurityService = getRoomSecurityService();
    roomSecurityService.blacklistRoom(roomName, reason);
    
    logger.info(`[RoomSecurityAPI] Room blacklisted by ${req.user.email}: ${roomName}`);
    
    res.json({
      success: true,
      message: 'Room blacklisted successfully',
      data: { roomName, reason }
    });
  } catch (error) {
    logger.error('[RoomSecurityAPI] Error blacklisting room:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to blacklist room'
    });
  }
});

/**
 * Remove room from blacklist
 * DELETE /api/university/room-security/blacklist/:roomName
 */
router.delete('/blacklist/:roomName', authenticateRequest, requireRole(['UNIVERSITY_ADMIN']), async (req, res) => {
  try {
    const { roomName } = req.params;
    
    const roomSecurityService = getRoomSecurityService();
    roomSecurityService.unblacklistRoom(roomName);
    
    logger.info(`[RoomSecurityAPI] Room unblacklisted by ${req.user.email}: ${roomName}`);
    
    res.json({
      success: true,
      message: 'Room removed from blacklist successfully',
      data: { roomName }
    });
  } catch (error) {
    logger.error('[RoomSecurityAPI] Error unblacklisting room:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to remove room from blacklist'
    });
  }
});

/**
 * Get room audit log
 * GET /api/university/room-security/audit
 */
router.get('/audit', authenticateRequest, requireRole(['UNIVERSITY_ADMIN']), async (req, res) => {
  try {
    const { limit = 100, offset = 0, roomName, userId, action } = req.query;
    
    const roomSecurityService = getRoomSecurityService();
    let auditLog = roomSecurityService.roomAuditLog;
    
    // Apply filters
    if (roomName) {
      auditLog = auditLog.filter(entry => entry.roomName === roomName);
    }
    
    if (userId) {
      auditLog = auditLog.filter(entry => entry.userId === userId);
    }
    
    if (action) {
      auditLog = auditLog.filter(entry => entry.action === action);
    }
    
    // Apply pagination
    const total = auditLog.length;
    const startIndex = parseInt(offset);
    const endIndex = startIndex + parseInt(limit);
    const paginatedLog = auditLog.slice(startIndex, endIndex);
    
    res.json({
      success: true,
      data: {
        auditLog: paginatedLog,
        pagination: {
          total,
          offset: startIndex,
          limit: parseInt(limit),
          hasMore: endIndex < total
        }
      },
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    logger.error('[RoomSecurityAPI] Error getting audit log:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get audit log'
    });
  }
});

/**
 * Force cleanup of empty rooms
 * POST /api/university/room-security/cleanup
 */
router.post('/cleanup', authenticateRequest, requireRole(['UNIVERSITY_ADMIN']), async (req, res) => {
  try {
    const roomSecurityService = getRoomSecurityService();
    const beforeStats = roomSecurityService.getRoomStats();
    
    // Perform cleanup
    roomSecurityService.performRoomCleanup();
    
    const afterStats = roomSecurityService.getRoomStats();
    
    logger.info(`[RoomSecurityAPI] Room cleanup performed by ${req.user.email}`, {
      before: beforeStats.totalRooms,
      after: afterStats.totalRooms,
      cleaned: beforeStats.totalRooms - afterStats.totalRooms
    });
    
    res.json({
      success: true,
      message: 'Room cleanup completed successfully',
      data: {
        before: beforeStats,
        after: afterStats,
        cleaned: beforeStats.totalRooms - afterStats.totalRooms
      }
    });
  } catch (error) {
    logger.error('[RoomSecurityAPI] Error performing room cleanup:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to perform room cleanup'
    });
  }
});

/**
 * Get user room memberships
 * GET /api/university/room-security/user/:userId/rooms
 */
router.get('/user/:userId/rooms', authenticateRequest, async (req, res) => {
  try {
    const { userId } = req.params;
    const requestingUser = req.user;
    
    // Users can only view their own room memberships unless they're admin
    if (userId !== requestingUser._id.toString() && !requireRole(['UNIVERSITY_ADMIN'])(requestingUser, null, () => {})) {
      return res.status(403).json({
        success: false,
        error: 'Access denied'
      });
    }
    
    const roomSecurityService = getRoomSecurityService();
    const userRooms = [];
    
    // Find all rooms the user is in
    for (const [roomName, roomInfo] of roomSecurityService.roomRegistry) {
      if (roomInfo.users.has(userId)) {
        const userInfo = roomInfo.users.get(userId);
        userRooms.push({
          roomName,
          roomType: roomInfo.type,
          joinedAt: userInfo.joinedAt,
          role: userInfo.role,
          department: userInfo.department
        });
      }
    }
    
    res.json({
      success: true,
      data: {
        userId,
        roomCount: userRooms.length,
        rooms: userRooms
      },
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    logger.error('[RoomSecurityAPI] Error getting user rooms:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get user rooms'
    });
  }
});

/**
 * Create a new persistent room
 * POST /api/university/room-security/room
 */
router.post('/room', authenticateRequest, requireRole(['UNIVERSITY_ADMIN']), async (req, res) => {
  try {
    const { roomName, roomType, allowedRoles, allowedDepartments, metadata } = req.body;
    
    if (!roomName || !roomType) {
      return res.status(400).json({
        success: false,
        error: 'Room name and type are required'
      });
    }
    
    const roomSecurityService = getRoomSecurityService();
    
    // Validate room name
    const validation = roomSecurityService.validateRoomName(roomName);
    if (!validation.isValid) {
      return res.status(400).json({
        success: false,
        error: validation.error
      });
    }
    
    // Create persistent room
    roomSecurityService.registerRoom(roomName, roomType, {
      persistent: true,
      allowedRoles: allowedRoles || [],
      allowedDepartments: allowedDepartments || [],
      metadata: metadata || {}
    });
    
    logger.info(`[RoomSecurityAPI] Persistent room created by ${req.user.email}: ${roomName} (${roomType})`);
    
    res.json({
      success: true,
      message: 'Room created successfully',
      data: {
        roomName,
        roomType,
        allowedRoles,
        allowedDepartments,
        metadata
      }
    });
  } catch (error) {
    logger.error('[RoomSecurityAPI] Error creating room:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to create room'
    });
  }
});

/**
 * Get room security configuration
 * GET /api/university/room-security/config
 */
router.get('/config', authenticateRequest, requireRole(['UNIVERSITY_ADMIN']), async (req, res) => {
  try {
    const roomSecurityService = getRoomSecurityService();
    
    res.json({
      success: true,
      data: {
        securityConfig: roomSecurityService.securityConfig,
        roomTypes: roomSecurityService.roomTypes,
        blacklistedRooms: Array.from(roomSecurityService.roomBlacklist)
      },
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    logger.error('[RoomSecurityAPI] Error getting room config:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get room configuration'
    });
  }
});

module.exports = router;