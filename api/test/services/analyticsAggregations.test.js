/**
 * Unit Tests for Analytics Aggregations Service
 * Tests all aggregation functions for correctness and edge cases
 */

// Mock winston logger
jest.mock('~/config/winston', () => ({
  logger: {
    error: jest.fn(),
    warn: jest.fn(),
    info: jest.fn(),
    debug: jest.fn(),
  },
}));

// Mock CompanyUsage model
const mockAggregate = jest.fn();
jest.mock('~/models/company', () => ({
  CompanyUsage: {
    aggregate: mockAggregate,
  },
}));

const {
  getRealTimeMetrics,
  getModelUsageBreakdown,
  getBusinessUnitBreakdown,
  getCostBreakdown,
  getCostSummary,
  getTimeSeriesData,
  getMonthlyTrend,
  getUserAnalytics,
  getUsageAnalytics,
  getModelPerformance,
  getUserActivityByDate,
  getUserModelUsage,
  getReportData,
  getCurrentPeriodSummary,
} = require('../../services/analyticsAggregations');

describe('Analytics Aggregations Service', () => {
  
  beforeEach(() => {
    jest.clearAllMocks();
    // Default mock response
    mockAggregate.mockResolvedValue([{
      totalRequests: 100,
      totalCost: 25.50,
      totalTokens: 5000,
      avgLatency: 1200,
      errorRate: 0.02,
    }]);
  });

  describe('getRealTimeMetrics', () => {
    test('should call aggregate with correct match criteria', async () => {
      const startDate = new Date('2024-01-01');
      
      await getRealTimeMetrics(startDate);
      
      expect(mockAggregate).toHaveBeenCalled();
      const pipeline = mockAggregate.mock.calls[0][0];
      expect(pipeline[0].$match.requestTime).toEqual({ $gte: startDate });
    });

    test('should include additional filters if provided', async () => {
      const startDate = new Date('2024-01-01');
      const filters = { businessUnit: 'Engineering' };
      
      await getRealTimeMetrics(startDate, filters);
      
      const pipeline = mockAggregate.mock.calls[0][0];
      expect(pipeline[0].$match.businessUnit).toBe('Engineering');
    });

    test('should return default values when no data', async () => {
      mockAggregate.mockResolvedValue([]);
      
      const result = await getRealTimeMetrics(new Date());
      
      expect(result.totalRequests).toBe(0);
      expect(result.totalCost).toBe(0);
    });

    test('should handle errors gracefully', async () => {
      mockAggregate.mockRejectedValue(new Error('DB Error'));
      
      await expect(getRealTimeMetrics(new Date())).rejects.toThrow('DB Error');
    });
  });

  describe('getModelUsageBreakdown', () => {
    test('should group by model and tier', async () => {
      const startDate = new Date('2024-01-01');
      mockAggregate.mockResolvedValue([
        { model: 'gpt-4', tier: 'premium', requestCount: 50 }
      ]);
      
      const result = await getModelUsageBreakdown(startDate);
      
      expect(mockAggregate).toHaveBeenCalled();
      expect(result).toHaveLength(1);
      expect(result[0].model).toBe('gpt-4');
    });

    test('should apply additional filters', async () => {
      const startDate = new Date('2024-01-01');
      const filters = { businessUnit: 'Marketing' };
      
      await getModelUsageBreakdown(startDate, filters);
      
      const pipeline = mockAggregate.mock.calls[0][0];
      expect(pipeline[0].$match.businessUnit).toBe('Marketing');
    });

    test('should return empty array when no data', async () => {
      mockAggregate.mockResolvedValue([]);
      
      const result = await getModelUsageBreakdown(new Date());
      
      expect(result).toEqual([]);
    });
  });

  describe('getBusinessUnitBreakdown', () => {
    test('should group by business unit', async () => {
      const startDate = new Date('2024-01-01');
      mockAggregate.mockResolvedValue([
        { businessUnit: 'Engineering', totalCost: 100 }
      ]);
      
      const result = await getBusinessUnitBreakdown(startDate);
      
      expect(mockAggregate).toHaveBeenCalled();
      expect(result[0].businessUnit).toBe('Engineering');
    });

    test('should calculate metrics per business unit', async () => {
      const startDate = new Date('2024-01-01');
      mockAggregate.mockResolvedValue([
        {
          businessUnit: 'Engineering',
          totalCost: 100,
          totalRequests: 50,
          totalTokens: 10000
        }
      ]);
      
      const result = await getBusinessUnitBreakdown(startDate);
      
      expect(result[0].totalCost).toBe(100);
      expect(result[0].totalRequests).toBe(50);
    });

    test('should handle null business units', async () => {
      mockAggregate.mockResolvedValue([
        { businessUnit: null, totalCost: 10 }
      ]);
      
      const result = await getBusinessUnitBreakdown(new Date());
      
      expect(result).toBeDefined();
    });
  });

  describe('getCostBreakdown', () => {
    test('should group by specified field', async () => {
      const startDate = new Date('2024-01-01');
      const groupBy = 'modelName';
      
      await getCostBreakdown(startDate, groupBy);
      
      expect(mockAggregate).toHaveBeenCalled();
    });

    test('should default to businessUnit grouping', async () => {
      const startDate = new Date('2024-01-01');
      
      await getCostBreakdown(startDate);
      
      expect(mockAggregate).toHaveBeenCalled();
    });

    test('should calculate input and output costs separately', async () => {
      mockAggregate.mockResolvedValue([
        {
          _id: 'gpt-4',
          inputCost: 15.50,
          outputCost: 10.25,
          totalCost: 25.75
        }
      ]);
      
      const result = await getCostBreakdown(new Date());
      
      expect(result[0].inputCost).toBe(15.50);
      expect(result[0].outputCost).toBe(10.25);
    });
  });

  describe('getCostSummary', () => {
    test('should return cost summary with multiple metrics', async () => {
      const startDate = new Date('2024-01-01');
      mockAggregate.mockResolvedValue([{
        totalCost: 100,
        inputCost: 60,
        outputCost: 40,
        avgCost: 2.50
      }]);
      
      const result = await getCostSummary(startDate);
      
      expect(result.totalCost).toBe(100);
      expect(result.avgCost).toBe(2.50);
    });

    test('should return zeros when no data', async () => {
      mockAggregate.mockResolvedValue([]);
      
      const result = await getCostSummary(new Date());
      
      expect(result.totalCost).toBe(0);
    });
  });

  describe('getTimeSeriesData', () => {
    test('should group by specified date format', async () => {
      const startDate = new Date('2024-01-01');
      const dateFormat = '%Y-%m-%d';
      
      await getTimeSeriesData(startDate, dateFormat);
      
      expect(mockAggregate).toHaveBeenCalled();
    });

    test('should default to daily format', async () => {
      const startDate = new Date('2024-01-01');
      
      await getTimeSeriesData(startDate);
      
      expect(mockAggregate).toHaveBeenCalled();
    });

    test('should return time series data', async () => {
      mockAggregate.mockResolvedValue([
        { date: '2024-01-01', requests: 100 },
        { date: '2024-01-02', requests: 150 }
      ]);
      
      const result = await getTimeSeriesData(new Date());
      
      expect(result).toHaveLength(2);
    });
  });

  describe('getMonthlyTrend', () => {
    test('should group by month', async () => {
      const startDate = new Date('2024-01-01');
      mockAggregate.mockResolvedValue([
        { month: '2024-01', requests: 1000 }
      ]);
      
      const result = await getMonthlyTrend(startDate);
      
      expect(mockAggregate).toHaveBeenCalled();
      expect(result[0].month).toBe('2024-01');
    });
  });

  describe('getUserAnalytics', () => {
    test('should filter by user IDs', async () => {
      const userIds = ['user1', 'user2'];
      const startDate = new Date('2024-01-01');
      
      await getUserAnalytics(userIds, startDate);
      
      const pipeline = mockAggregate.mock.calls[0][0];
      expect(pipeline[0].$match.userId).toEqual({ $in: userIds });
    });

    test('should return user-specific analytics', async () => {
      mockAggregate.mockResolvedValue([
        { userId: 'user1', totalRequests: 50 }
      ]);
      
      const result = await getUserAnalytics(['user1'], new Date());
      
      expect(result[0].userId).toBe('user1');
    });
  });

  describe('getUsageAnalytics', () => {
    test('should group by specified period', async () => {
      const startDate = new Date('2024-01-01');
      const endDate = new Date('2024-01-31');
      const groupBy = 'day';
      
      await getUsageAnalytics(startDate, endDate, groupBy);
      
      expect(mockAggregate).toHaveBeenCalled();
    });

    test('should handle different grouping periods', async () => {
      const periods = ['hour', 'day', 'week', 'month'];
      
      for (const period of periods) {
        mockAggregate.mockClear();
        await getUsageAnalytics(new Date(), new Date(), period);
        expect(mockAggregate).toHaveBeenCalled();
      }
    });
  });

  describe('getModelPerformance', () => {
    test('should calculate performance metrics per model', async () => {
      mockAggregate.mockResolvedValue([
        {
          model: 'gpt-4',
          avgLatency: 1200,
          successRate: 0.98,
          totalRequests: 100
        }
      ]);
      
      const result = await getModelPerformance(new Date());
      
      expect(result[0].avgLatency).toBe(1200);
      expect(result[0].successRate).toBe(0.98);
    });
  });

  describe('getUserActivityByDate', () => {
    test('should filter by specific user', async () => {
      const userId = 'user123';
      const startDate = new Date('2024-01-01');
      
      await getUserActivityByDate(userId, startDate);
      
      const pipeline = mockAggregate.mock.calls[0][0];
      expect(pipeline[0].$match.userId).toBe(userId);
    });

    test('should group by date', async () => {
      mockAggregate.mockResolvedValue([
        { date: '2024-01-01', requests: 10 }
      ]);
      
      const result = await getUserActivityByDate('user1', new Date());
      
      expect(result).toBeDefined();
    });
  });

  describe('getUserModelUsage', () => {
    test('should get model usage for specific user', async () => {
      const userId = 'user123';
      // Mock returns array with _id, then function transforms to model property
      mockAggregate.mockResolvedValue([
        { _id: 'gpt-4', requests: 50, cost: 10, tokens: 5000 }
      ]);
      
      const result = await getUserModelUsage(userId, new Date());
      
      expect(result[0].model).toBe('gpt-4');
      expect(result[0].percentage).toBeDefined();
    });
  });

  describe('getReportData', () => {
    test('should compile comprehensive report data', async () => {
      mockAggregate.mockResolvedValue([{
        _id: { date: '2024-01-01', businessUnit: 'Engineering', model: 'gpt-4' },
        totalCost: 500,
        requestCount: 1000,
        totalTokens: 50000
      }]);
      
      const result = await getReportData(new Date());
      
      expect(result[0]._id.date).toBe('2024-01-01');
      expect(result[0].totalCost).toBe(500);
    });
  });

  describe('getCurrentPeriodSummary', () => {
    test('should summarize period between two dates', async () => {
      const startDate = new Date('2024-01-01');
      const endDate = new Date('2024-01-31');
      
      await getCurrentPeriodSummary(startDate, endDate);
      
      const pipeline = mockAggregate.mock.calls[0][0];
      expect(pipeline[0].$match.requestTime.$gte).toEqual(startDate);
      expect(pipeline[0].$match.requestTime.$lte).toEqual(endDate);
    });

    test('should return default values when no data', async () => {
      mockAggregate.mockResolvedValue([]);
      
      const result = await getCurrentPeriodSummary(new Date(), new Date());
      
      expect(result.totalCost).toBe(0);
      expect(result.totalRequests).toBe(0);
      expect(result.totalTokens).toBe(0);
    });
  });

  describe('Error Handling', () => {
    test('all functions should handle database errors', async () => {
      const dbError = new Error('Database connection failed');
      mockAggregate.mockRejectedValue(dbError);
      
      await expect(getRealTimeMetrics(new Date())).rejects.toThrow(dbError);
      await expect(getModelUsageBreakdown(new Date())).rejects.toThrow(dbError);
      await expect(getBusinessUnitBreakdown(new Date())).rejects.toThrow(dbError);
    });

    test('should handle null dates', async () => {
      await getRealTimeMetrics(null);
      expect(mockAggregate).toHaveBeenCalled();
    });

    test('should handle undefined dates', async () => {
      await getRealTimeMetrics(undefined);
      expect(mockAggregate).toHaveBeenCalled();
    });
  });

  describe('Integration Tests', () => {
    test('all functions should call CompanyUsage.aggregate', async () => {
      const startDate = new Date('2024-01-01');
      
      await getRealTimeMetrics(startDate);
      await getModelUsageBreakdown(startDate);
      await getBusinessUnitBreakdown(startDate);
      await getCostBreakdown(startDate);
      await getCostSummary(startDate);
      
      expect(mockAggregate).toHaveBeenCalledTimes(5);
    });

    test('functions should accept additional filters', async () => {
      const filters = { businessUnit: 'Engineering', modelTier: 'premium' };
      
      await getRealTimeMetrics(new Date(), filters);
      const pipeline = mockAggregate.mock.calls[0][0];
      
      expect(pipeline[0].$match.businessUnit).toBe('Engineering');
      expect(pipeline[0].$match.modelTier).toBe('premium');
    });
  });

  describe('Return Value Validation', () => {
    test('getRealTimeMetrics should return object with required fields', async () => {
      const result = await getRealTimeMetrics(new Date());
      
      expect(result).toHaveProperty('totalRequests');
      expect(result).toHaveProperty('totalCost');
      expect(result).toHaveProperty('totalTokens');
    });

    test('functions returning arrays should handle empty results', async () => {
      mockAggregate.mockResolvedValue([]);
      
      const result1 = await getModelUsageBreakdown(new Date());
      const result2 = await getBusinessUnitBreakdown(new Date());
      
      expect(Array.isArray(result1)).toBe(true);
      expect(Array.isArray(result2)).toBe(true);
      expect(result1).toHaveLength(0);
      expect(result2).toHaveLength(0);
    });
  });
});
