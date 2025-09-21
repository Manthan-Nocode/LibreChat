const WebSocket = require('ws');
const jwt = require('jsonwebtoken');
const { User } = require('../models');

class UniversityWebSocketServer {
  constructor(server) {
    this.wss = new WebSocket.Server({
      server,
      path: '/ws/university',
      verifyClient: this.verifyClient.bind(this)
    });

    this.clients = new Map(); // userId -> websocket connection
    this.rooms = new Map(); // universityId -> Set of userIds

    this.initialize();
  }

  async verifyClient(info) {
    try {
      const url = new URL(info.req.url, 'http://localhost');
      const token = url.searchParams.get('token');

      if (!token) return false;

      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(decoded.id);

      if (!user || !['ADMIN', 'SUPER_ADMIN'].includes(user.role)) {
        return false;
      }

      info.req.user = user;
      return true;

    } catch (error) {
      console.error('WebSocket verification failed:', error);
      return false;
    }
  }

  initialize() {
    this.wss.on('connection', this.handleConnection.bind(this));
    this.startHealthCheck();

    // Listen to database changes for real-time updates
    this.startChangeStreams();

    console.log('University WebSocket server initialized');
  }

  handleConnection(ws, req) {
    const user = req.user;
    const universityId = user.universityId?.toString();

    ws.userId = user.id;
    ws.universityId = universityId;
    ws.isAlive = true;

    // Add client to tracking
    this.clients.set(user.id, ws);

    // Add to university room
    if (universityId) {
      if (!this.rooms.has(universityId)) {
        this.rooms.set(universityId, new Set());
      }
      this.rooms.get(universityId).add(user.id);
    }

    ws.on('message', (message) => this.handleMessage(ws, message));
    ws.on('close', () => this.handleDisconnection(ws));
    ws.on('pong', () => { ws.isAlive = true; });

    // Send initial connection data
    this.sendToClient(ws, {
      type: 'connection_established',
      data: {
        userId: user.id,
        universityId,
        timestamp: new Date().toISOString()
      }
    });

    console.log(`University admin connected: ${user.email}`);
  }

  handleMessage(ws, message) {
    try {
      const data = JSON.parse(message);

      switch (data.type) {
        case 'subscribe':
          this.handleSubscription(ws, data.channels);
          break;
        case 'unsubscribe':
          this.handleUnsubscription(ws, data.channels);
          break;
        case 'request_update':
          this.handleUpdateRequest(ws, data.resource);
          break;
      }
    } catch (error) {
      console.error('WebSocket message error:', error);
    }
  }

  handleDisconnection(ws) {
    const { userId, universityId } = ws;

    // Remove from tracking
    this.clients.delete(userId);

    // Remove from university room
    if (universityId && this.rooms.has(universityId)) {
      this.rooms.get(universityId).delete(userId);
      if (this.rooms.get(universityId).size === 0) {
        this.rooms.delete(universityId);
      }
    }

    console.log(`University admin disconnected: ${userId}`);
  }

  // Send message to specific client
  sendToClient(ws, message) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({
        ...message,
        timestamp: Date.now()
      }));
    }
  }

  // Broadcast to all clients in university
  broadcastToUniversity(universityId, message) {
    const userIds = this.rooms.get(universityId?.toString());
    if (!userIds) return;

    for (const userId of userIds) {
      const ws = this.clients.get(userId);
      if (ws) {
        this.sendToClient(ws, message);
      }
    }
  }

  // Broadcast system-wide notifications
  broadcast(message) {
    for (const ws of this.clients.values()) {
      this.sendToClient(ws, message);
    }
  }

  startHealthCheck() {
    setInterval(() => {
      this.wss.clients.forEach((ws) => {
        if (!ws.isAlive) {
          console.log(`Terminating inactive connection: ${ws.userId}`);
          this.handleDisconnection(ws);
          return ws.terminate();
        }

        ws.isAlive = false;
        ws.ping();
      });
    }, 30000); // 30 seconds
  }

  // Listen to database changes for real-time updates
  startChangeStreams() {
    const mongoose = require('mongoose');
    const { UniversityUsage, UniversityBudget } = require('../models/university');

    // Watch usage collection for real-time metrics
    const usageChangeStream = UniversityUsage.watch([
      { $match: { operationType: 'insert' } }
    ]);

    usageChangeStream.on('change', (change) => {
      if (change.operationType === 'insert') {
        const usage = change.fullDocument;
        this.broadcastToUniversity(usage.universityId, {
          type: 'usage_update',
          data: {
            model: usage.model,
            cost: usage.cost.total,
            tokens: usage.tokensUsed.total,
            timestamp: usage.requestTime
          }
        });
      }
    });

    // Watch budget collection for budget alerts
    const budgetChangeStream = UniversityBudget.watch([
      { $match: { operationType: 'update' } }
    ]);

    budgetChangeStream.on('change', (change) => {
      if (change.operationType === 'update') {
        const { documentKey, updateDescription } = change;

        // Check if budget thresholds were crossed
        if (updateDescription.updatedFields['alerts']) {
          this.handleBudgetAlert(documentKey._id, updateDescription.updatedFields);
        }
      }
    });
  }

  async handleBudgetAlert(budgetId, updatedFields) {
    try {
      const { UniversityBudget } = require('../models/university');
      const budget = await UniversityBudget.findById(budgetId);

      if (budget && budget.alerts) {
        const triggeredAlerts = budget.alerts.filter(alert => alert.triggered);

        for (const alert of triggeredAlerts) {
          this.broadcastToUniversity(budget.universityId, {
            type: 'budget_alert',
            data: {
              type: alert.type,
              message: alert.message,
              threshold: alert.threshold,
              currentSpent: budget.spent.total,
              totalBudget: budget.allocations.total
            }
          });
        }
      }
    } catch (error) {
      console.error('Budget alert handling error:', error);
    }
  }
}

module.exports = UniversityWebSocketServer;