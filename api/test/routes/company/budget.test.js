/**
 * Integration Tests for Budget Routes
 * Tests error handling, validation, and budget operations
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
  createTestBudgets,
  generateTestToken,
} = require('../../setup/testDatabase');

const { User } = require('~/models');
const { CompanyBudget } = require('~/models/company');
const asyncHandler = require('~/middleware/asyncHandler');
const { ValidationError } = require('~/utils/errors');

let app;
let testUsers;
let testBudgets;
let adminToken;
let userToken;

describe('Budget Routes - Integration Tests', () => {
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

    // Budget routes
    const router = express.Router();

    // Get all budgets
    router.get(
      '/',
      checkAdminOrHigher,
      asyncHandler(async (req, res) => {
        const { businessUnit, period, isActive } = req.query;

        // Build query
        const query = { companyId: req.user.companyId };
        if (businessUnit) query.businessUnit = businessUnit;
        if (period) query.period = period;
        if (isActive !== undefined) query.isActive = isActive === 'true';

        const budgets = await CompanyBudget.find(query).sort({ startDate: -1 }).lean();

        res.json({
          success: true,
          data: budgets,
        });
      })
    );

    // Get budget by ID
    router.get(
      '/:id',
      checkAdminOrHigher,
      asyncHandler(async (req, res) => {
        const { id } = req.params;

        // Validate ObjectId
        if (!mongoose.Types.ObjectId.isValid(id)) {
          throw new ValidationError('Invalid budget ID');
        }

        const budget = await CompanyBudget.findById(id);

        if (!budget) {
          throw new ValidationError('Budget not found');
        }

        res.json({
          success: true,
          data: budget,
        });
      })
    );

    // Create budget
    router.post(
      '/',
      checkAdminOrHigher,
      asyncHandler(async (req, res) => {
        const { businessUnit, period, budgetAmount, startDate, endDate } = req.body;

        // Validation
        if (!businessUnit) {
          throw new ValidationError('businessUnit is required');
        }
        if (!period) {
          throw new ValidationError('period is required');
        }
        if (!budgetAmount || budgetAmount <= 0) {
          throw new ValidationError('budgetAmount must be a positive number');
        }
        if (!startDate) {
          throw new ValidationError('startDate is required');
        }
        if (!endDate) {
          throw new ValidationError('endDate is required');
        }

        // Validate period
        const validPeriods = ['daily', 'weekly', 'monthly', 'quarterly', 'yearly'];
        if (!validPeriods.includes(period)) {
          throw new ValidationError(`period must be one of: ${validPeriods.join(', ')}`);
        }

        // Validate dates
        const start = new Date(startDate);
        const end = new Date(endDate);

        if (isNaN(start.getTime()) || isNaN(end.getTime())) {
          throw new ValidationError('Invalid date format');
        }

        if (start >= end) {
          throw new ValidationError('startDate must be before endDate');
        }

        // Check for overlapping budgets
        const overlapping = await CompanyBudget.findOne({
          companyId: req.user.companyId,
          businessUnit,
          period,
          isActive: true,
          $or: [
            { startDate: { $lte: end }, endDate: { $gte: start } },
          ],
        });

        if (overlapping) {
          throw new ValidationError('A budget already exists for this period and business unit');
        }

        // Create budget
        const budget = await CompanyBudget.create({
          companyId: req.user.companyId,
          businessUnit,
          period,
          budgetAmount,
          spent: 0,
          startDate: start,
          endDate: end,
          isActive: true,
        });

        res.status(201).json({
          success: true,
          data: budget,
        });
      })
    );

    // Update budget
    router.put(
      '/:id',
      checkAdminOrHigher,
      asyncHandler(async (req, res) => {
        const { id } = req.params;
        const { budgetAmount, isActive } = req.body;

        // Validate ObjectId
        if (!mongoose.Types.ObjectId.isValid(id)) {
          throw new ValidationError('Invalid budget ID');
        }

        // Find budget
        const budget = await CompanyBudget.findById(id);
        if (!budget) {
          throw new ValidationError('Budget not found');
        }

        // Validation
        if (budgetAmount !== undefined && budgetAmount <= 0) {
          throw new ValidationError('budgetAmount must be a positive number');
        }

        // Update fields
        if (budgetAmount !== undefined) budget.budgetAmount = budgetAmount;
        if (isActive !== undefined) budget.isActive = isActive;

        await budget.save();

        res.json({
          success: true,
          data: budget,
        });
      })
    );

    // Delete budget
    router.delete(
      '/:id',
      checkAdminOrHigher,
      asyncHandler(async (req, res) => {
        const { id } = req.params;

        // Validate ObjectId
        if (!mongoose.Types.ObjectId.isValid(id)) {
          throw new ValidationError('Invalid budget ID');
        }

        const budget = await CompanyBudget.findByIdAndDelete(id);

        if (!budget) {
          throw new ValidationError('Budget not found');
        }

        res.json({
          success: true,
          message: 'Budget deleted successfully',
        });
      })
    );

    app.use('/api/company/budget', router);

    // Create test data
    testUsers = await createTestUsers(User);
    testBudgets = await createTestBudgets(CompanyBudget);

    // Generate tokens
    adminToken = generateTestToken(testUsers.admin);
    userToken = generateTestToken(testUsers.user);
  });

  afterAll(async () => {
    await clearTestDb();
    await disconnectTestDb();
  });

  describe('GET /api/company/budget', () => {
    test('should require authentication', async () => {
      const res = await request(app).get('/api/company/budget');

      expect(res.status).toBe(401);
    });

    test('should require admin role', async () => {
      const res = await request(app)
        .get('/api/company/budget')
        .set('Authorization', `Bearer ${userToken}`);

      expect(res.status).toBe(403);
    });

    test('should return all budgets for admin', async () => {
      const res = await request(app)
        .get('/api/company/budget')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(Array.isArray(res.body.data)).toBe(true);
      expect(res.body.data.length).toBeGreaterThan(0);
    });

    test('should filter by businessUnit', async () => {
      const res = await request(app)
        .get('/api/company/budget?businessUnit=Engineering')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.every((b) => b.businessUnit === 'Engineering')).toBe(true);
    });

    test('should filter by period', async () => {
      const res = await request(app)
        .get('/api/company/budget?period=monthly')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.every((b) => b.period === 'monthly')).toBe(true);
    });

    test('should filter by isActive', async () => {
      const res = await request(app)
        .get('/api/company/budget?isActive=true')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.every((b) => b.isActive === true)).toBe(true);
    });
  });

  describe('GET /api/company/budget/:id', () => {
    test('should require authentication', async () => {
      const res = await request(app).get(`/api/company/budget/${testBudgets[0]._id}`);

      expect(res.status).toBe(401);
    });

    test('should require admin role', async () => {
      const res = await request(app)
        .get(`/api/company/budget/${testBudgets[0]._id}`)
        .set('Authorization', `Bearer ${userToken}`);

      expect(res.status).toBe(403);
    });

    test('should validate budget ID format', async () => {
      const res = await request(app)
        .get('/api/company/budget/invalid-id')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(400);
      expect(res.body.code).toBe('VALIDATION_ERROR');
      expect(res.body.error).toContain('Invalid budget ID');
    });

    test('should return 400 if budget not found', async () => {
      const fakeId = new mongoose.Types.ObjectId();
      const res = await request(app)
        .get(`/api/company/budget/${fakeId}`)
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(400);
      expect(res.body.error).toContain('Budget not found');
    });

    test('should return budget by ID', async () => {
      const res = await request(app)
        .get(`/api/company/budget/${testBudgets[0]._id}`)
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data._id).toBe(testBudgets[0]._id.toString());
    });
  });

  describe('POST /api/company/budget', () => {
    test('should require authentication', async () => {
      const res = await request(app).post('/api/company/budget').send({});

      expect(res.status).toBe(401);
    });

    test('should require admin role', async () => {
      const res = await request(app)
        .post('/api/company/budget')
        .set('Authorization', `Bearer ${userToken}`)
        .send({});

      expect(res.status).toBe(403);
    });

    test('should validate required fields', async () => {
      const res = await request(app)
        .post('/api/company/budget')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({});

      expect(res.status).toBe(400);
      expect(res.body.code).toBe('VALIDATION_ERROR');
      expect(res.body.error).toContain('businessUnit is required');
    });

    test('should validate budgetAmount is positive', async () => {
      const res = await request(app)
        .post('/api/company/budget')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          businessUnit: 'Sales',
          period: 'monthly',
          budgetAmount: -100,
          startDate: '2025-11-01',
          endDate: '2025-11-30',
        });

      expect(res.status).toBe(400);
      expect(res.body.error).toContain('positive number');
    });

    test('should validate period value', async () => {
      const res = await request(app)
        .post('/api/company/budget')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          businessUnit: 'Sales',
          period: 'invalid',
          budgetAmount: 1000,
          startDate: '2025-11-01',
          endDate: '2025-11-30',
        });

      expect(res.status).toBe(400);
      expect(res.body.error).toContain('period must be one of');
    });

    test('should validate date range', async () => {
      const res = await request(app)
        .post('/api/company/budget')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          businessUnit: 'Sales',
          period: 'monthly',
          budgetAmount: 1000,
          startDate: '2025-11-30',
          endDate: '2025-11-01',
        });

      expect(res.status).toBe(400);
      expect(res.body.error).toContain('startDate must be before endDate');
    });

    test('should detect overlapping budgets', async () => {
      const res = await request(app)
        .post('/api/company/budget')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          businessUnit: 'Engineering',
          period: 'monthly',
          budgetAmount: 1500,
          startDate: '2025-10-01',
          endDate: '2025-10-31',
        });

      expect(res.status).toBe(400);
      expect(res.body.error).toContain('already exists');
    });

    test('should create budget successfully', async () => {
      const res = await request(app)
        .post('/api/company/budget')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          businessUnit: 'Sales',
          period: 'monthly',
          budgetAmount: 2000,
          startDate: '2025-11-01',
          endDate: '2025-11-30',
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toHaveProperty('_id');
      expect(res.body.data.businessUnit).toBe('Sales');
      expect(res.body.data.budgetAmount).toBe(2000);
      expect(res.body.data.spent).toBe(0);
      expect(res.body.data.isActive).toBe(true);
    });
  });

  describe('PUT /api/company/budget/:id', () => {
    test('should require authentication', async () => {
      const res = await request(app)
        .put(`/api/company/budget/${testBudgets[0]._id}`)
        .send({});

      expect(res.status).toBe(401);
    });

    test('should require admin role', async () => {
      const res = await request(app)
        .put(`/api/company/budget/${testBudgets[0]._id}`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({});

      expect(res.status).toBe(403);
    });

    test('should validate budget ID', async () => {
      const res = await request(app)
        .put('/api/company/budget/invalid-id')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ budgetAmount: 1500 });

      expect(res.status).toBe(400);
      expect(res.body.error).toContain('Invalid budget ID');
    });

    test('should validate budgetAmount is positive', async () => {
      const res = await request(app)
        .put(`/api/company/budget/${testBudgets[0]._id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ budgetAmount: -500 });

      expect(res.status).toBe(400);
      expect(res.body.error).toContain('positive number');
    });

    test('should update budget successfully', async () => {
      const res = await request(app)
        .put(`/api/company/budget/${testBudgets[0]._id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ budgetAmount: 1500, isActive: false });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.budgetAmount).toBe(1500);
      expect(res.body.data.isActive).toBe(false);
    });
  });

  describe('DELETE /api/company/budget/:id', () => {
    test('should require authentication', async () => {
      const res = await request(app).delete(`/api/company/budget/${testBudgets[0]._id}`);

      expect(res.status).toBe(401);
    });

    test('should require admin role', async () => {
      const res = await request(app)
        .delete(`/api/company/budget/${testBudgets[0]._id}`)
        .set('Authorization', `Bearer ${userToken}`);

      expect(res.status).toBe(403);
    });

    test('should validate budget ID', async () => {
      const res = await request(app)
        .delete('/api/company/budget/invalid-id')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(400);
      expect(res.body.error).toContain('Invalid budget ID');
    });

    test('should delete budget successfully', async () => {
      // Create a budget to delete
      const budget = await CompanyBudget.create({
        companyId: 'test-company-id',
        businessUnit: 'HR',
        period: 'monthly',
        budgetAmount: 500,
        spent: 0,
        startDate: new Date('2025-12-01'),
        endDate: new Date('2025-12-31'),
        isActive: true,
      });

      const res = await request(app)
        .delete(`/api/company/budget/${budget._id}`)
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.message).toContain('deleted successfully');

      // Verify deleted
      const deleted = await CompanyBudget.findById(budget._id);
      expect(deleted).toBeNull();
    });
  });
});
