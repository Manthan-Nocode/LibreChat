const { Server } = require('socket.io');
const { createServer } = require('http');
const { logger } = require('@librechat/data-schemas');

// Import all WebSocket services
const RealTimeSyncManager = require('../websockets/realTimeSync');
const ActivityTracker = require('../middleware/activityTracker');
const { initializeBudgetMonitor } = require('../websockets/budgetMonitor');

/**
 * Initialize comprehensive WebSocket system for deep admin-user integration
 * This creates the Socket.IO server and sets up all real-time services
 */

class WebSocketService {
  constructor() {
    this.httpServer = null;
    this.io = null;
    this.realTimeSyncManager = null;
    this.activityTracker = null;
  }

  async initialize(app) {
    try {
      // Create HTTP server from Express app
      this.httpServer = createServer(app);

      // Initialize Socket.IO server
      this.io = new Server(this.httpServer, {
        cors: {
          origin: process.env.CLIENT_ORIGIN || "http://localhost:3090",
          methods: ["GET", "POST"],
          credentials: true
        },
        transports: ['websocket', 'polling'],
        pingTimeout: 60000,
        pingInterval: 25000,
        upgradeTimeout: 30000,
        allowEIO3: true
      });

      // Initialize real-time sync manager for deep admin-user integration
      this.realTimeSyncManager = new RealTimeSyncManager(this.io);
      
      // Initialize activity tracker
      this.activityTracker = new ActivityTracker(this.realTimeSyncManager);

      // Initialize existing WebSocket services
      await this.initializeExistingServices();

      // Set up global error handling
      this.setupErrorHandling();

      logger.info('🔄 WebSocket service initialized with deep admin-user integration');
      
      return {
        io: this.io,
        httpServer: this.httpServer,
        realTimeSyncManager: this.realTimeSyncManager,
        activityTracker: this.activityTracker
      };

    } catch (error) {
      logger.error('❌ Failed to initialize WebSocket service:', error);
      throw error;
    }
  }

  async initializeExistingServices() {
    try {
      // Initialize budget monitoring
      if (initializeBudgetMonitor) {
        initializeBudgetMonitor(this.io);
        logger.info('✅ Budget monitor initialized');
      }

      // Initialize other existing services
      // You can add other WebSocket services here as needed
      
    } catch (error) {
      logger.error('❌ Failed to initialize existing WebSocket services:', error);
    }
  }

  setupErrorHandling() {
    this.io.on('connection_error', (error) => {
      logger.error('WebSocket connection error:', error);
    });

    this.io.engine.on('connection_error', (error) => {
      logger.error('WebSocket engine error:', error);
    });
  }

  // Get middleware for activity tracking
  getActivityTrackingMiddleware() {
    return this.activityTracker?.trackActivity();
  }

  // Get real-time sync manager for use in routes
  getRealTimeSyncManager() {
    return this.realTimeSyncManager;
  }

  // Get Socket.IO instance
  getIO() {
    return this.io;
  }

  // Start the HTTP server
  listen(port, host, callback) {
    if (this.httpServer) {
      return this.httpServer.listen(port, host, callback);
    } else {
      throw new Error('WebSocket service not initialized');
    }
  }

  // Cleanup on shutdown
  close() {
    if (this.io) {
      this.io.close();
    }
    if (this.httpServer) {
      this.httpServer.close();
    }
  }
}

// Create singleton instance
const webSocketService = new WebSocketService();

module.exports = webSocketService;