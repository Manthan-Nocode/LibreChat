/**
 * Integration Tests for Admin Routes
 * Tests error handling, authentication, and database operations
 */

const express = require('express');
const request = require('supertest');
const mongoose = require('mongoose');

// Mock winston logger to avoid noise in tests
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
  createTestQuotas,
  generateTestToken,
} = require('../../setup/testDatabase');

const { User } = require('~/models');
const { CompanyUsage, CompanyQuota } = require('~/models/company');
const asyncHandler = require('~/middleware/asyncHandler');
const { ValidationError, DatabaseError } = require('~/utils/errors');

let app;
let testUsers;
let adminToken;
let userToken;

describe('Admin Routes - Integration Tests', () => {
  beforeAll(async () => {
    // Connect to test database
    await connectTestDb();

    // Create Express app with middleware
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

    // Import actual route handlers (simplified for testing)
    const router = express.Router();
    const { gracefulExecute } = require('~/utils/gracefulHandler');

    // Dashboard route
    router.get(
      '/dashboard',
      checkAdminOrHigher,
      asyncHandler(async (req, res) => {
        const { timeframe = '24h' } = req.query;

        // Validate timeframe
        const validTimeframes = ['1h', '24h', '7d', '30d', 'all'];
        if (!validTimeframes.includes(timeframe)) {
          throw new ValidationError(
            `Invalid timeframe. Must be one of: ${validTimeframes.join(', ')}`
          );
        }

        // Calculate date range
        let startDate = new Date();
        switch (timeframe) {
          case '1h':
            startDate.setHours(startDate.getHours() - 1);
            break;
          case '24h':
            startDate.setDate(startDate.getDate() - 1);
            break;
          case '7d':
            startDate.setDate(startDate.getDate() - 7);
            break;
          case '30d':
            startDate.setDate(startDate.getDate() - 30);
            break;
          case 'all':
            startDate = new Date('2020-01-01');
            break;
          default:
            startDate.setDate(startDate.getDate() - 1);
        }

        // Get metrics with graceful error handling
        const result = await gracefulExecute([
          {
            name: 'realTimeMetrics',
            fn: async () =>
              CompanyUsage.aggregate([
                {
                  $match: {
                    requestTime: { $gte: startDate },
                    'tokensUsed.total': { $exists: true, $gt: 0 },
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
            fallback: [],
            critical: true,
          },
          {
            name: 'totalUsers',
            fn: async () => User.countDocuments(),
            fallback: 0,
          },
          {
            name: 'activeUsers',
            fn: async () => User.countDocuments({ lastLoginIP: { $exists: true } }),
            fallback: 0,
          },
        ]);

        const metrics = result.realTimeMetrics[0] || {
          totalRequests: 0,
          totalCost: 0,
          totalTokens: 0,
          averageLatency: 0,
          errorCount: 0,
        };

        res.json({
          success: true,
          data: {
            ...metrics,
            totalUsers: result.totalUsers,
            activeUsers: result.activeUsers,
          },
          warnings: result.warnings,
        });
      })
    );

    // Users list route
    router.get(
      '/users',
      checkAdminOrHigher,
      asyncHandler(async (req, res) => {
        const users = await User.find().select('-password -refreshToken').lean();
        res.json({ success: true, data: users });
      })
    );

    // Update user quota route
    router.post(
      '/user/quota',
      checkAdminOrHigher,
      asyncHandler(async (req, res) => {
        const { userId, tokenLimit, costLimit } = req.body;

        // Validation
        if (!userId) {
          throw new ValidationError('userId is required');
        }
        if (tokenLimit !== undefined && (typeof tokenLimit !== 'number' || tokenLimit < 0)) {
          throw new ValidationError('tokenLimit must be a positive number');
        }
        if (costLimit !== undefined && (typeof costLimit !== 'number' || costLimit < 0)) {
          throw new ValidationError('costLimit must be a positive number');
        }

        // Check user exists
        const user = await User.findById(userId);
        if (!user) {
          throw new ValidationError('User not found');
        }

        // Calculate current period
        const now = new Date();
        const currentMonth = now.getMonth() + 1;
        const currentYear = now.getFullYear();
        const periodStart = new Date(currentYear, now.getMonth(), 1);
        const periodEnd = new Date(currentYear, now.getMonth() + 1, 0);

        // Update or create quota
        const quota = await CompanyQuota.findOneAndUpdate(
          { userId },
          {
            $set: {
              tokenLimit: tokenLimit || 100000,
              costLimit: costLimit || 10.0,
              companyId: user.companyId,
              userRole: user.role.toLowerCase(),
              currentPeriod: {
                month: currentMonth,
                year: currentYear,
                startDate: periodStart,
                endDate: periodEnd,
              },
            },
          },
          { upsert: true, new: true }
        );

        res.json({ success: true, data: quota });
      })
    );

    app.use('/api/company/admin', router);

    // Create test data
    testUsers = await createTestUsers(User);
    await createTestUsage(CompanyUsage, testUsers);
    await createTestQuotas(CompanyQuota, testUsers);

    // Generate tokens
    adminToken = generateTestToken(testUsers.admin);
    userToken = generateTestToken(testUsers.user);
  });

  afterAll(async () => {
    await clearTestDb();
    await disconnectTestDb();
  });

  describe('GET /api/company/admin/dashboard', () => {
    test('should require authentication', async () => {
      const res = await request(app).get('/api/company/admin/dashboard');

      expect(res.status).toBe(401);
      expect(res.body.error).toBeDefined();
    });

    test('should require admin role', async () => {
      const res = await request(app)
        .get('/api/company/admin/dashboard')
        .set('Authorization', `Bearer ${userToken}`);

      expect(res.status).toBe(403);
      expect(res.body.error).toBe('Access denied');
    });

    test('should return dashboard metrics for admin', async () => {
      const res = await request(app)
        .get('/api/company/admin/dashboard')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toHaveProperty('totalRequests');
      expect(res.body.data).toHaveProperty('totalCost');
      expect(res.body.data).toHaveProperty('totalTokens');
      expect(res.body.data).toHaveProperty('totalUsers');
      expect(res.body.data).toHaveProperty('activeUsers');
      expect(res.body.data.totalUsers).toBeGreaterThan(0);
    });

    test('should validate timeframe parameter', async () => {
      const res = await request(app)
        .get('/api/company/admin/dashboard?timeframe=invalid')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.code).toBe('VALIDATION_ERROR');
      expect(res.body.error).toContain('Invalid timeframe');
    });

    test('should accept valid timeframe values', async () => {
      const timeframes = ['1h', '24h', '7d', '30d', 'all'];

      for (const timeframe of timeframes) {
        const res = await request(app)
          .get(`/api/company/admin/dashboard?timeframe=${timeframe}`)
          .set('Authorization', `Bearer ${adminToken}`);

        expect(res.status).toBe(200);
        expect(res.body.success).toBe(true);
      }
    });

    test('should handle database errors gracefully', async () => {
      // Mock database error
      const originalAggregate = CompanyUsage.aggregate;
      CompanyUsage.aggregate = jest.fn().mockRejectedValue(new Error('Database connection lost'));

      const res = await request(app)
        .get('/api/company/admin/dashboard')
        .set('Authorization', `Bearer ${adminToken}`);

      // Should still return 200 with fallback data due to gracefulExecute
      expect(res.status).toBe(200);
      expect(res.body.data).toBeDefined();

      // Restore original method
      CompanyUsage.aggregate = originalAggregate;
    });
  });

  describe('GET /api/company/admin/users', () => {
    test('should require authentication', async () => {
      const res = await request(app).get('/api/company/admin/users');

      expect(res.status).toBe(401);
    });

    test('should require admin role', async () => {
      const res = await request(app)
        .get('/api/company/admin/users')
        .set('Authorization', `Bearer ${userToken}`);

      expect(res.status).toBe(403);
    });

    test('should return list of users for admin', async () => {
      const res = await request(app)
        .get('/api/company/admin/users')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(Array.isArray(res.body.data)).toBe(true);
      expect(res.body.data.length).toBeGreaterThan(0);

      // Verify password is not included
      const firstUser = res.body.data[0];
      expect(firstUser.password).toBeUndefined();
      expect(firstUser.refreshToken).toBeUndefined();
    });

    test('should handle database errors', async () => {
      // Mock database error
      const originalFind = User.find;
      User.find = jest.fn(() => ({
        select: jest.fn(() => ({
          lean: jest.fn().mockRejectedValue(new Error('Database error')),
        })),
      }));

      const res = await request(app)
        .get('/api/company/admin/users')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(500);
      expect(res.body.success).toBe(false);
      expect(res.body.code).toBe('INTERNAL_ERROR');

      // Restore original method
      User.find = originalFind;
    });
  });

  describe('POST /api/company/admin/user/quota', () => {
    test('should require authentication', async () => {
      const res = await request(app)
        .post('/api/company/admin/user/quota')
        .send({ userId: testUsers.user._id, tokenLimit: 50000 });

      expect(res.status).toBe(401);
    });

    test('should require admin role', async () => {
      const res = await request(app)
        .post('/api/company/admin/user/quota')
        .set('Authorization', `Bearer ${userToken}`)
        .send({ userId: testUsers.user._id, tokenLimit: 50000 });

      expect(res.status).toBe(403);
    });

    test('should validate required fields', async () => {
      const res = await request(app)
        .post('/api/company/admin/user/quota')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({});

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.code).toBe('VALIDATION_ERROR');
      expect(res.body.error).toContain('userId is required');
    });

    test('should validate tokenLimit is positive number', async () => {
      const res = await request(app)
        .post('/api/company/admin/user/quota')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ userId: testUsers.user._id, tokenLimit: -1000 });

      expect(res.status).toBe(400);
      expect(res.body.code).toBe('VALIDATION_ERROR');
      expect(res.body.error).toContain('positive number');
    });

    test('should validate costLimit is positive number', async () => {
      const res = await request(app)
        .post('/api/company/admin/user/quota')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ userId: testUsers.user._id, costLimit: -10 });

      expect(res.status).toBe(400);
      expect(res.body.code).toBe('VALIDATION_ERROR');
      expect(res.body.error).toContain('positive number');
    });

    test('should validate user exists', async () => {
      const fakeUserId = new mongoose.Types.ObjectId();
      const res = await request(app)
        .post('/api/company/admin/user/quota')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ userId: fakeUserId, tokenLimit: 50000 });

      expect(res.status).toBe(400);
      expect(res.body.code).toBe('VALIDATION_ERROR');
      expect(res.body.error).toContain('User not found');
    });

    test('should update quota successfully', async () => {
      const res = await request(app)
        .post('/api/company/admin/user/quota')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          userId: testUsers.user._id.toString(),
          tokenLimit: 75000,
          costLimit: 7.5,
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toHaveProperty('tokenLimit', 75000);
      expect(res.body.data).toHaveProperty('costLimit', 7.5);
    });

    test('should create quota if not exists', async () => {
      // Create a new user without quota
      const newUser = await User.create({
        name: 'New User',
        email: 'newuser@test.com',
        username: 'newuser',
        role: 'USER',
        companyId: 'test-company-id',
        password: 'hashedpassword123',
      });

      const res = await request(app)
        .post('/api/company/admin/user/quota')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          userId: newUser._id.toString(),
          tokenLimit: 100000,
          costLimit: 10.0,
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toHaveProperty('tokenLimit', 100000);
    });
  });
});
