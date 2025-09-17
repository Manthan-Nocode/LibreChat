const express = require('express');
const router = express.Router();
const enhancedErrorHandler = require('../server/middleware/enhancedErrorHandler');
const portManager = require('../server/utils/portManager');
const { logger } = require('@librechat/data-schemas');

/**
 * Health check endpoints for monitoring backend stability
 * Provides detailed system health information and WebSocket status
 */

// Main health check endpoint
router.get('/', async (req, res) => {
  try {
    const healthStatus = enhancedErrorHandler.getHealthStatus();
    const currentPort = portManager.getCurrentPort();

    const response = {
      status: healthStatus.status,
      timestamp: healthStatus.timestamp,
      uptime: healthStatus.uptime,
      port: currentPort,
      services: {
        database: 'connected', // Will be updated based on actual DB connection
        websocket: 'enabled',
        authentication: 'enabled'
      },
      performance: {
        memory: healthStatus.memory,
        nodeVersion: process.version,
        platform: process.platform
      },
      resilience: healthStatus.recovery,
      errors: healthStatus.errors
    };

    // Check WebSocket status
    if (req.app.get('io')) {
      const io = req.app.get('io');
      response.services.websocket = {
        status: 'active',
        connections: io.sockets ? io.sockets.sockets.size : 0,
        rooms: io.sockets ? Object.keys(io.sockets.adapter.rooms).length : 0
      };
    }

    // Set appropriate status code based on health
    const statusCode = healthStatus.status === 'healthy' ? 200 : 503;

    res.status(statusCode).json(response);

  } catch (error) {
    logger.error('Health check failed:', error);
    res.status(500).json({
      status: 'error',
      message: 'Health check failed',
      error: error.message,
      timestamp: new Date().toISOString()
    });
  }
});

// Detailed health check with diagnostics
router.get('/detailed', async (req, res) => {
  try {
    const healthStatus = enhancedErrorHandler.getHealthStatus();
    const currentPort = portManager.getCurrentPort();

    // Database connectivity check
    let dbStatus = 'unknown';
    try {
      // Simple DB connectivity check
      const mongoose = require('mongoose');
      if (mongoose.connection.readyState === 1) {
        dbStatus = 'connected';
      } else {
        dbStatus = 'disconnected';
      }
    } catch (error) {
      dbStatus = 'error';
    }

    // WebSocket detailed status
    let websocketDetails = { status: 'disabled' };
    if (req.app.get('io')) {
      const io = req.app.get('io');
      websocketDetails = {
        status: 'active',
        connections: io.sockets ? io.sockets.sockets.size : 0,
        rooms: io.sockets ? Object.keys(io.sockets.adapter.rooms).length : 0,
        engine: io.engine ? {
          clientsCount: io.engine.clientsCount,
          packetsSent: io.engine.packetsSent,
          packetsReceived: io.engine.packetsReceived
        } : null
      };
    }

    const detailedResponse = {
      status: healthStatus.status,
      timestamp: healthStatus.timestamp,
      uptime: healthStatus.uptime,
      port: currentPort,
      services: {
        database: dbStatus,
        websocket: websocketDetails,
        authentication: 'enabled'
      },
      performance: {
        memory: healthStatus.memory,
        cpu: process.cpuUsage(),
        nodeVersion: process.version,
        platform: process.platform,
        arch: process.arch
      },
      resilience: healthStatus.recovery,
      errors: healthStatus.errors,
      system: {
        pid: process.pid,
        cwd: process.cwd(),
        argv: process.argv,
        env: {
          NODE_ENV: process.env.NODE_ENV,
          PORT: process.env.PORT,
          HOST: process.env.HOST
        }
      }
    };

    const statusCode = healthStatus.status === 'healthy' ? 200 : 503;
    res.status(statusCode).json(detailedResponse);

  } catch (error) {
    logger.error('Detailed health check failed:', error);
    res.status(500).json({
      status: 'error',
      message: 'Detailed health check failed',
      error: error.message,
      timestamp: new Date().toISOString()
    });
  }
});

// Simple liveness check for load balancers
router.get('/live', (req, res) => {
  res.status(200).json({
    status: 'alive',
    timestamp: new Date().toISOString(),
    pid: process.pid
  });
});

// Readiness check
router.get('/ready', async (req, res) => {
  try {
    const healthStatus = enhancedErrorHandler.getHealthStatus();

    // Check if services are ready
    const isReady = healthStatus.recovery.canAcceptRequests;

    res.status(isReady ? 200 : 503).json({
      status: isReady ? 'ready' : 'not ready',
      timestamp: new Date().toISOString(),
      checks: {
        recovery: healthStatus.recovery,
        canAcceptRequests: isReady
      }
    });
  } catch (error) {
    res.status(503).json({
      status: 'not ready',
      timestamp: new Date().toISOString(),
      error: error.message
    });
  }
});

module.exports = router;