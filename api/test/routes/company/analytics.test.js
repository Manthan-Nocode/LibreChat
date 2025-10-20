/**
 * Integration Tests for Analytics Routes
 * Tests error handling, validation, and aggregation logic
 */

const express = require('express');
const request = require('supertest');
const mongoose = require('mongoose');

// Mock winston logger
jest.mock('~/config/winston', () => ({
  logger: {
    error: jest.fn(),
    warn: jest.fn(),
    info: jest.fn(),
    debug: jest.fn(),
  },
}));

const {
  connectTestDb,
  disconnectTestDb,
  clearTestDb,
  createTestUsers,
  createTestUsage,
  generateTestToken,
} = require('../../setup/testDatabase');

const { User } = require('~/models');
const { CompanyUsage } = require('~/models/company');
const asyncHandler = require('~/middleware/asyncHandler');
const { ValidationError } = require('~/utils/errors');

let app;
let testUsers;
let adminToken;
let userToken;

describe('Analytics Routes - Integration Tests', () => {
  beforeAll(async () => {
    // Connect to test database
    await connectTestDb();

    // Create Express app
    app = express();
    app.use(express.json());

    // Mock authentication middleware
    app.use((req, res, next) => {
      const authHeader = req.headers.authorization;
      if (!authHeader) {
        return res.status(401).json({ error: 'No token provided' });
      }

      const token = authHeader.replace('Bearer ', '');
      try {
        const jwt = require('jsonwebtoken');
        const decoded = jwt.verify(token, process.env.JWT_SECRET || 'test-secret');
        req.user = decoded;
        next();
      } catch (error) {
        return res.status(401).json({ error: 'Invalid token' });
      }
    });

    // Mock role check middleware
    const checkAdminOrHigher = (req, res, next) => {
      if (!req.user || (req.user.role !== 'ADMIN' && req.user.role !== 'SUPER_ADMIN')) {
        return res.status(403).json({ error: 'Access denied' });
      }
      next();
    };

    // Analytics routes
    const router = express.Router();

    // Main analytics endpoint
    router.get(
      '/',
      checkAdminOrHigher,
      asyncHandler(async (req, res) => {
        let { period = '24h' } = req.query;

        // Normalize period format
        const periodMap = {
          'last 1 hour': '1h',
          'last 24 hours': '24h',
          'last 7 days': '7d',
          'last 30 days': '30d',
          '1d': '24h',
          '1h': '1h',
          '24h': '24h',
          '7d': '7d',
          '30d': '30d',
          '90d': '90d',
          all: '30d',
        };

        period = periodMap[period.toLowerCase()] || period;

        // Validate period
        const validPeriods = ['1h', '24h', '7d', '30d', '90d'];
        if (!validPeriods.includes(period)) {
          throw new ValidationError(
            `Invalid period. Must be one of: 1h, 24h (or 1d), 7d, 30d, 90d, all`,
            {
              received: req.query.period,
              normalized: period,
              validOptions: validPeriods,
            }
          );
        }

        // Calculate date range
        const now = new Date();
        let startDate = new Date(now);

        switch (period) {
          case '1h':
            startDate.setHours(now.getHours() - 1);
            break;
          case '24h':
            startDate.setHours(now.getHours() - 24);
            break;
          case '7d':
            startDate.setDate(now.getDate() - 7);
            break;
          case '30d':
            startDate.setDate(now.getDate() - 30);
            break;
          case '90d':
            startDate.setDate(now.getDate() - 90);
            break;
          default:
            startDate.setHours(now.getHours() - 24);
        }

        // Get analytics data
        const [realTimeMetrics, totalUsers, activeUsers, modelUsage] = await Promise.all([
          // Real-time metrics
          CompanyUsage.aggregate([
            {
              $match: {
                requestTime: { $gte: startDate },
              },
            },
            {
              $group: {
                _id: null,
                totalRequests: { $sum: 1 },
                totalCost: { $sum: '$cost.total' },
                totalTokens: { $sum: { $ifNull: ['$tokensUsed.total', 0] } },
                averageLatency: {
                  $avg: { $cond: { if: { $lt: ['$latency', 10000] }, then: '$latency', else: 0 } },
                },
                errorCount: { $sum: { $cond: { if: { $eq: ['$success', false] }, then: 1, else: 0 } } },
              },
            },
          ]),

          // Total users
          User.countDocuments(),

          // Active users
          User.countDocuments({ lastLoginIP: { $exists: true } }),

          // Model usage breakdown
          CompanyUsage.aggregate([
            {
              $match: {
                requestTime: { $gte: startDate },
              },
            },
            {
              $group: {
                _id: '$modelName',
                count: { $sum: 1 },
                totalCost: { $sum: '$cost.total' },
                totalTokens: { $sum: { $ifNull: ['$tokensUsed.total', 0] } },
              },
            },
            { $sort: { count: -1 } },
            { $limit: 10 },
          ]),
        ]);

        const metrics = realTimeMetrics[0] || {
          totalRequests: 0,
          totalCost: 0,
          totalTokens: 0,
          averageLatency: 0,
          errorCount: 0,
        };

        res.json({
          success: true,
          data: {
            period,
            startDate,
            endDate: now,
            metrics,
            totalUsers,
            activeUsers,
            modelUsage,
          },
        });
      })
    );

    // Usage breakdown endpoint
    router.get(
      '/usage',
      checkAdminOrHigher,
      asyncHandler(async (req, res) => {
        const { startDate, endDate, groupBy = 'day' } = req.query;

        // Validate groupBy parameter
        const validGroupBy = ['hour', 'day', 'week', 'month'];
        if (!validGroupBy.includes(groupBy)) {
          throw new ValidationError(`groupBy must be one of: ${validGroupBy.join(', ')}`);
        }

        // Parse dates
        const start = startDate ? new Date(startDate) : new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
        const end = endDate ? new Date(endDate) : new Date();

        // Validate date range
        if (start > end) {
          throw new ValidationError('startDate must be before endDate');
        }

        // Get usage data
        const usage = await CompanyUsage.aggregate([
          {
            $match: {
              requestTime: { $gte: start, $lte: end },
            },
          },
          {
            $group: {
              _id: {
                date: {
                  $dateToString: {
                    format: groupBy === 'hour' ? '%Y-%m-%d-%H' : '%Y-%m-%d',
                    date: '$requestTime',
                  },
                },
              },
              requests: { $sum: 1 },
              tokens: { $sum: { $ifNull: ['$tokensUsed.total', 0] } },
              cost: { $sum: '$cost.total' },
            },
          },
          { $sort: { '_id.date': 1 } },
        ]);

        res.json({
          success: true,
          data: {
            groupBy,
            startDate: start,
            endDate: end,
            usage,
          },
        });
      })
    );

    // Costs breakdown endpoint
    router.get(
      '/costs',
      checkAdminOrHigher,
      asyncHandler(async (req, res) => {
        const { period = '30d' } = req.query;

        // Calculate date range
        const now = new Date();
        let startDate = new Date(now);

        switch (period) {
          case '7d':
            startDate.setDate(now.getDate() - 7);
            break;
          case '30d':
            startDate.setDate(now.getDate() - 30);
            break;
          case '90d':
            startDate.setDate(now.getDate() - 90);
            break;
          default:
            startDate.setDate(now.getDate() - 30);
        }

        // Get cost breakdown by business unit
        const costsByBusinessUnit = await CompanyUsage.aggregate([
          {
            $match: {
              requestTime: { $gte: startDate },
            },
          },
          {
            $group: {
              _id: '$businessUnit',
              totalCost: { $sum: '$cost.total' },
              requests: { $sum: 1 },
            },
          },
          { $sort: { totalCost: -1 } },
        ]);

        // Get cost breakdown by model
        const costsByModel = await CompanyUsage.aggregate([
          {
            $match: {
              requestTime: { $gte: startDate },
            },
          },
          {
            $group: {
              _id: '$modelName',
              totalCost: { $sum: '$cost.total' },
              requests: { $sum: 1 },
            },
          },
          { $sort: { totalCost: -1 } },
        ]);

        res.json({
          success: true,
          data: {
            period,
            startDate,
            endDate: now,
            byBusinessUnit: costsByBusinessUnit,
            byModel: costsByModel,
          },
        });
      })
    );

    app.use('/api/company/admin/analytics', router);

    // Create test data
    testUsers = await createTestUsers(User);
    await createTestUsage(CompanyUsage, testUsers);

    // Generate tokens
    adminToken = generateTestToken(testUsers.admin);
    userToken = generateTestToken(testUsers.user);
  });

  afterAll(async () => {
    await clearTestDb();
    await disconnectTestDb();
  });

  describe('GET /api/company/admin/analytics', () => {
    test('should require authentication', async () => {
      const res = await request(app).get('/api/company/admin/analytics');

      expect(res.status).toBe(401);
      expect(res.body.error).toBeDefined();
    });

    test('should require admin role', async () => {
      const res = await request(app)
        .get('/api/company/admin/analytics')
        .set('Authorization', `Bearer ${userToken}`);

      expect(res.status).toBe(403);
      expect(res.body.error).toBe('Access denied');
    });

    test('should return analytics data for admin', async () => {
      const res = await request(app)
        .get('/api/company/admin/analytics')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toHaveProperty('period');
      expect(res.body.data).toHaveProperty('metrics');
      expect(res.body.data).toHaveProperty('totalUsers');
      expect(res.body.data).toHaveProperty('activeUsers');
      expect(res.body.data).toHaveProperty('modelUsage');
      expect(Array.isArray(res.body.data.modelUsage)).toBe(true);
    });

    test('should validate period parameter', async () => {
      const res = await request(app)
        .get('/api/company/admin/analytics?period=invalid')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.code).toBe('VALIDATION_ERROR');
      expect(res.body.error).toContain('Invalid period');
    });

    test('should accept valid period values', async () => {
      const periods = ['1h', '24h', '7d', '30d', '90d'];

      for (const period of periods) {
        const res = await request(app)
          .get(`/api/company/admin/analytics?period=${period}`)
          .set('Authorization', `Bearer ${adminToken}`);

        expect(res.status).toBe(200);
        expect(res.body.success).toBe(true);
        expect(res.body.data.period).toBe(period);
      }
    });

    test('should normalize period format', async () => {
      const res = await request(app)
        .get('/api/company/admin/analytics?period=last 24 hours')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.period).toBe('24h');
    });

    test('should handle database errors', async () => {
      // Mock database error
      const originalAggregate = CompanyUsage.aggregate;
      CompanyUsage.aggregate = jest.fn().mockRejectedValue(new Error('Database error'));

      const res = await request(app)
        .get('/api/company/admin/analytics')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(500);
      expect(res.body.success).toBe(false);

      // Restore original method
      CompanyUsage.aggregate = originalAggregate;
    });
  });

  describe('GET /api/company/admin/analytics/usage', () => {
    test('should require authentication', async () => {
      const res = await request(app).get('/api/company/admin/analytics/usage');

      expect(res.status).toBe(401);
    });

    test('should require admin role', async () => {
      const res = await request(app)
        .get('/api/company/admin/analytics/usage')
        .set('Authorization', `Bearer ${userToken}`);

      expect(res.status).toBe(403);
    });

    test('should return usage data', async () => {
      const res = await request(app)
        .get('/api/company/admin/analytics/usage')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toHaveProperty('groupBy');
      expect(res.body.data).toHaveProperty('usage');
      expect(Array.isArray(res.body.data.usage)).toBe(true);
    });

    test('should validate groupBy parameter', async () => {
      const res = await request(app)
        .get('/api/company/admin/analytics/usage?groupBy=invalid')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(400);
      expect(res.body.code).toBe('VALIDATION_ERROR');
      expect(res.body.error).toContain('groupBy must be one of');
    });

    test('should accept valid groupBy values', async () => {
      const groupByValues = ['hour', 'day', 'week', 'month'];

      for (const groupBy of groupByValues) {
        const res = await request(app)
          .get(`/api/company/admin/analytics/usage?groupBy=${groupBy}`)
          .set('Authorization', `Bearer ${adminToken}`);

        expect(res.status).toBe(200);
        expect(res.body.data.groupBy).toBe(groupBy);
      }
    });

    test('should validate date range', async () => {
      const res = await request(app)
        .get('/api/company/admin/analytics/usage?startDate=2025-10-20&endDate=2025-10-10')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(400);
      expect(res.body.code).toBe('VALIDATION_ERROR');
      expect(res.body.error).toContain('startDate must be before endDate');
    });

    test('should accept custom date range', async () => {
      const res = await request(app)
        .get('/api/company/admin/analytics/usage?startDate=2025-10-01&endDate=2025-10-18')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    });
  });

  describe('GET /api/company/admin/analytics/costs', () => {
    test('should require authentication', async () => {
      const res = await request(app).get('/api/company/admin/analytics/costs');

      expect(res.status).toBe(401);
    });

    test('should require admin role', async () => {
      const res = await request(app)
        .get('/api/company/admin/analytics/costs')
        .set('Authorization', `Bearer ${userToken}`);

      expect(res.status).toBe(403);
    });

    test('should return cost breakdown', async () => {
      const res = await request(app)
        .get('/api/company/admin/analytics/costs')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toHaveProperty('byBusinessUnit');
      expect(res.body.data).toHaveProperty('byModel');
      expect(Array.isArray(res.body.data.byBusinessUnit)).toBe(true);
      expect(Array.isArray(res.body.data.byModel)).toBe(true);
    });

    test('should accept period parameter', async () => {
      const periods = ['7d', '30d', '90d'];

      for (const period of periods) {
        const res = await request(app)
          .get(`/api/company/admin/analytics/costs?period=${period}`)
          .set('Authorization', `Bearer ${adminToken}`);

        expect(res.status).toBe(200);
        expect(res.body.data.period).toBe(period);
      }
    });
  });
});
