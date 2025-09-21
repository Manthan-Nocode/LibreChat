const WebSocket = require('ws');
const jwt = require('jsonwebtoken');
const { logger } = require('@librechat/data-schemas');
const { User } = require('~/db/models');

class UniversityWebSocketServer {
  constructor(server) {
    this.wss = new WebSocket.Server({
      server,
      path: '/ws/university',
      clientTracking: true,
      maxPayload: 1024 * 1024, // 1MB limit
      verifyClient: this.verifyClient.bind(this)
    });

    this.clients = new Map(); // userId -> {ws, subscriptions, lastPing}
    this.healthCheckInterval = null;
    this.metrics = {
      totalConnections: 0,
      activeConnections: 0,
      messagesSent: 0,
      messagesReceived: 0,
      errors: 0,
      connectionStartTime: Date.now()
    };

    this.initialize();
  }

  initialize() {
    this.wss.on('connection', this.handleConnection.bind(this));
    this.wss.on('error', this.handleServerError.bind(this));
    this.startHealthCheck();
    this.startMetricsCollector();

    logger.info('University WebSocket server initialized');
  }

  async verifyClient(info, callback) {
    try {
      const url = new URL(info.req.url, `http://${info.req.headers.host}`);
      const token = url.searchParams.get('token') || info.req.headers['authorization']?.split(' ')[1];

      if (!token) {
        return callback(false, 401, 'Authentication required');
      }

      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(decoded.id).select('+role').lean();

      if (!user || !this.isUniversityAdmin(user)) {
        return callback(false, 403, 'Unauthorized access');
      }

      info.req.user = user;
      return callback(true);
    } catch (error) {
      logger.error('WebSocket authentication failed:', error);
      return callback(false, 401, 'Authentication failed');
    }
  }

  isUniversityAdmin(user) {
    return ['ADMIN', 'SUPER_ADMIN'].includes(user.role);
  }

  async handleConnection(ws, req) {
    const user = req.user;
    const clientId = `${user.id}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

    this.metrics.totalConnections++;
    this.metrics.activeConnections++;

    const clientInfo = {
      ws,
      user,
      clientId,
      subscriptions: new Set(['dashboard', 'alerts']),
      connectedAt: Date.now(),
      lastPing: Date.now(),
      isAlive: true,
      messageCount: 0
    };

    this.clients.set(clientId, clientInfo);

    ws.userId = user.id;
    ws.clientId = clientId;
    ws.isAlive = true;

    logger.info(`University admin connected: ${user.email} (${clientId})`);

    // Send initial data
    await this.sendInitialData(ws, user);

    // Setup event handlers
    ws.on('message', (message) => this.handleMessage(ws, message));
    ws.on('close', (code, reason) => this.handleDisconnection(clientId, code, reason));
    ws.on('error', (error) => this.handleError(clientId, error));
    ws.on('pong', () => this.handlePong(clientId));
  }

  async sendInitialData(ws, user) {
    try {
      const initialData = {
        type: 'connection_established',
        data: {
          clientId: ws.clientId,
          user: {
            id: user.id,
            email: user.email,
            role: user.role,
            name: user.name
          },
          timestamp: Date.now(),
          features: ['real-time-updates', 'dashboard-sync', 'notifications']
        }
      };

      await this.sendToClient(ws, initialData);
    } catch (error) {
      logger.error('Failed to send initial data:', error);
    }
  }

  async handleMessage(ws, message) {
    const clientInfo = this.clients.get(ws.clientId);
    if (!clientInfo) return;

    clientInfo.messageCount++;
    this.metrics.messagesReceived++;

    try {
      const data = JSON.parse(message.toString());

      switch (data.type) {
        case 'subscribe':
          await this.handleSubscribe(ws, data);
          break;
        case 'unsubscribe':
          await this.handleUnsubscribe(ws, data);
          break;
        case 'ping':
          await this.handlePing(ws);
          break;
        case 'dashboard_request':
          await this.handleDashboardRequest(ws, data);
          break;
        case 'user_action':
          await this.handleUserAction(ws, data, clientInfo.user);
          break;
        default:
          logger.warn(`Unknown message type: ${data.type} from ${ws.clientId}`);
      }
    } catch (error) {
      this.metrics.errors++;
      logger.error(`Message handling error for ${ws.clientId}:`, error);
      await this.sendError(ws, 'Invalid message format', error);
    }
  }

  async handleSubscribe(ws, data) {
    const { channels } = data;
    const clientInfo = this.clients.get(ws.clientId);

    if (clientInfo && Array.isArray(channels)) {
      channels.forEach(channel => clientInfo.subscriptions.add(channel));

      await this.sendToClient(ws, {
        type: 'subscription_confirmed',
        data: { channels, timestamp: Date.now() }
      });

      logger.info(`Client ${ws.clientId} subscribed to: ${channels.join(', ')}`);
    }
  }

  async handleUnsubscribe(ws, data) {
    const { channels } = data;
    const clientInfo = this.clients.get(ws.clientId);

    if (clientInfo && Array.isArray(channels)) {
      channels.forEach(channel => clientInfo.subscriptions.delete(channel));

      await this.sendToClient(ws, {
        type: 'unsubscription_confirmed',
        data: { channels, timestamp: Date.now() }
      });
    }
  }

  async handlePing(ws) {
    const clientInfo = this.clients.get(ws.clientId);
    if (clientInfo) {
      clientInfo.lastPing = Date.now();
      await this.sendToClient(ws, {
        type: 'pong',
        data: { timestamp: Date.now() }
      });
    }
  }

  async handleDashboardRequest(ws, data) {
    try {
      const { timeframe = '24h', force = false } = data;
      const { UniversityUsage, UniversityBudget } = require('~/models/university');

      const startDate = this.getTimeframeStartDate(timeframe);
      const endDate = new Date();

      const [metrics, departmentUsage, modelUsage, budgetSummary] = await Promise.all([
        UniversityUsage.getRealTimeMetrics(),
        UniversityUsage.getDepartmentUsage('all', startDate, endDate),
        this.getModelUsage(startDate, endDate),
        UniversityBudget.getBudgetSummary(startDate, endDate)
      ]);

      const dashboardData = {
        type: 'dashboard_update',
        data: {
          timeframe,
          overview: this.formatOverview(metrics[0]),
          departmentUsage,
          modelUsage,
          budgetSummary,
          timestamp: Date.now()
        }
      };

      await this.sendToClient(ws, dashboardData);
    } catch (error) {
      logger.error('Dashboard request error:', error);
      await this.sendError(ws, 'Failed to fetch dashboard data', error);
    }
  }

  async handleUserAction(ws, data, user) {
    const { action, targetUserId, details } = data;

    logger.info('User action via WebSocket:', {
      userId: user.id,
      action,
      targetUserId,
      details
    });

    // Broadcast action to other admins
    await this.broadcastToChannel('admin_actions', {
      type: 'user_action',
      data: {
        performedBy: {
          id: user.id,
          name: user.name,
          email: user.email
        },
        action,
        targetUserId,
        details,
        timestamp: Date.now()
      }
    }, [ws.clientId]);
  }

  async broadcastToChannel(channel, message, excludeClientIds = []) {
    const messageString = JSON.stringify(message);

    for (const [clientId, clientInfo] of this.clients) {
      if (!excludeClientIds.includes(clientId) && clientInfo.subscriptions.has(channel)) {
        try {
          if (clientInfo.ws.readyState === WebSocket.OPEN) {
            clientInfo.ws.send(messageString);
            this.metrics.messagesSent++;
          }
        } catch (error) {
          logger.error(`Failed to send to client ${clientId}:`, error);
        }
      }
    }
  }

  async sendRealTimeUpdate(type, data, targetUserIds = null) {
    const message = {
      type,
      data: {
        ...data,
        timestamp: Date.now()
      }
    };

    if (targetUserIds) {
      // Send to specific users
      for (const [clientId, clientInfo] of this.clients) {
        if (targetUserIds.includes(clientInfo.user.id)) {
          await this.sendToClient(clientInfo.ws, message);
        }
      }
    } else {
      // Broadcast to all connected admins
      await this.broadcastToChannel('dashboard', message);
    }
  }

  async sendToClient(ws, message) {
    if (ws.readyState === WebSocket.OPEN) {
      try {
        ws.send(JSON.stringify(message));
        this.metrics.messagesSent++;
      } catch (error) {
        throw new Error(`Failed to send message: ${error.message}`);
      }
    }
  }

  async sendError(ws, message, error = null) {
    await this.sendToClient(ws, {
      type: 'error',
      data: {
        message,
        error: error ? error.message : null,
        timestamp: Date.now()
      }
    });
  }

  handleDisconnection(clientId, code, reason) {
    const clientInfo = this.clients.get(clientId);
    if (clientInfo) {
      this.metrics.activeConnections--;
      logger.info(`Client disconnected: ${clientId} (${code}) - ${reason}`);

      // Log disconnection duration
      const connectionDuration = Date.now() - clientInfo.connectedAt;
      logger.info(`Connection stats for ${clientId}:`, {
        duration: connectionDuration,
        messages: clientInfo.messageCount,
        subscriptions: Array.from(clientInfo.subscriptions)
      });

      this.clients.delete(clientId);
    }
  }

  handleError(clientId, error) {
    this.metrics.errors++;
    logger.error(`WebSocket error for client ${clientId}:`, error);
    const clientInfo = this.clients.get(clientId);
    if (clientInfo) {
      clientInfo.ws.terminate();
      this.clients.delete(clientId);
      this.metrics.activeConnections--;
    }
  }

  handlePong(clientId) {
    const clientInfo = this.clients.get(clientId);
    if (clientInfo) {
      clientInfo.lastPing = Date.now();
      clientInfo.isAlive = true;
    }
  }

  startHealthCheck() {
    this.healthCheckInterval = setInterval(() => {
      const now = Date.now();

      for (const [clientId, clientInfo] of this.clients) {
        if (!clientInfo.isAlive) {
          logger.info(`Terminating inactive connection: ${clientId}`);
          clientInfo.ws.terminate();
          this.clients.delete(clientId);
          this.metrics.activeConnections--;
          continue;
        }

        if (now - clientInfo.lastPing > 60000) { // 60 seconds timeout
          logger.warn(`Client ${clientId} timeout, sending ping`);
          clientInfo.ws.ping();
        }

        clientInfo.isAlive = false;
      }
    }, 30000); // 30 seconds
  }

  startMetricsCollector() {
    setInterval(() => {
      this.logMetrics();
    }, 60000); // Log metrics every minute
  }

  logMetrics() {
    const uptime = Date.now() - this.metrics.connectionStartTime;
    const avgConnectionsPerMinute = (this.metrics.totalConnections / (uptime / 60000)).toFixed(2);

    logger.info('WebSocket metrics:', {
      ...this.metrics,
      uptime: `${(uptime / 1000 / 60).toFixed(1)}m`,
      avgConnectionsPerMinute,
      messagesPerMinute: (this.metrics.messagesSent / (uptime / 60000)).toFixed(2)
    });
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

  formatOverview(metrics) {
    if (!metrics) return {
      totalRequests: 0,
      totalCost: 0,
      totalTokens: 0,
      averageLatency: 0,
      errorRate: 0,
      premiumUsagePercentage: 0
    };

    return {
      totalRequests: metrics.totalRequests || 0,
      totalCost: metrics.totalCost || 0,
      totalTokens: metrics.totalTokens || 0,
      averageLatency: metrics.averageLatency || 0,
      errorRate: (metrics.errorRate || 0) * 100,
      premiumUsagePercentage: metrics.totalRequests > 0 ?
        ((metrics.premiumUsage || 0) / metrics.totalRequests * 100) : 0
    };
  }

  shutdown() {
    if (this.healthCheckInterval) {
      clearInterval(this.healthCheckInterval);
    }

    for (const [clientId, clientInfo] of this.clients) {
      clientInfo.ws.close(1000, 'Server shutting down');
    }

    this.clients.clear();
    this.wss.close();
    logger.info('University WebSocket server shut down');
  }
}

module.exports = UniversityWebSocketServer;