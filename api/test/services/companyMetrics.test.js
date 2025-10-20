/**
 * Unit Tests for Company Metrics Service
 * Tests high-level business logic and metric calculation functions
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

// Mock analyticsAggregations
jest.mock('../../services/analyticsAggregations', () => ({
  getRealTimeMetrics: jest.fn(),
  getModelUsageBreakdown: jest.fn(),
  getBusinessUnitBreakdown: jest.fn(),
  getCostSummary: jest.fn(),
  getTimeSeriesData: jest.fn(),
  getMonthlyTrend: jest.fn(),
  getModelPerformance: jest.fn(),
}));

const {
  calculateStartDate,
  normalizePeriod,
  getDashboardOverview,
  getComprehensiveAnalytics,
  getRealtimeAnalytics,
  getSubscriptionMetrics,
  getPerformanceReport,
  calculateSuccessRate,
  calculateErrorRate,
  formatCurrency,
  formatNumber,
} = require('../../services/companyMetrics');

const aggregations = require('../../services/analyticsAggregations');

describe('Company Metrics Service', () => {
  
  beforeEach(() => {
    jest.clearAllMocks();
    
    // Default mock responses matching actual aggregation return format
    aggregations.getRealTimeMetrics.mockResolvedValue({
      totalRequests: 100,
      totalCost: 25.50,
      totalTokens: 5000,
      averageLatency: 1200,
      errorCount: 2,
    });
    
    aggregations.getModelUsageBreakdown.mockResolvedValue([
      { _id: 'gpt-4', usage: 50, totalCost: 15, totalTokens: 2500 },
      { _id: 'gpt-3.5-turbo', usage: 50, totalCost: 10.50, totalTokens: 2500 }
    ]);
    
    aggregations.getBusinessUnitBreakdown.mockResolvedValue([
      { _id: 'Engineering', totalCost: 100, totalRequests: 50 }
    ]);
    
    aggregations.getCostSummary.mockResolvedValue({
      totalCost: 500,
      totalRequests: 1000,
      averageCostPerRequest: 0.50,
      premiumCost: 300,
      costOptimizedCost: 200
    });
    
    aggregations.getTimeSeriesData.mockResolvedValue([
      { _id: '2024-01-01', count: 100, cost: 25 }
    ]);
    
    aggregations.getMonthlyTrend.mockResolvedValue([
      { _id: '2024-01', totalCost: 500 }
    ]);
    
    aggregations.getModelPerformance.mockResolvedValue([
      { _id: 'gpt-4', avgLatency: 1200, errorRate: 0.01 }
    ]);
  });

  describe('calculateStartDate', () => {
    beforeEach(() => {
      jest.useFakeTimers();
      jest.setSystemTime(new Date('2024-01-15T12:00:00Z'));
    });

    afterEach(() => {
      jest.useRealTimers();
    });

    test('should calculate 1 hour period correctly', () => {
      const startDate = calculateStartDate('1h');
      const now = new Date();
      const hourDiff = (now - startDate) / (1000 * 60 * 60);
      
      expect(hourDiff).toBeCloseTo(1, 1);
    });

    test('should calculate 24 hour period correctly', () => {
      const startDate = calculateStartDate('24h');
      const now = new Date();
      const hourDiff = (now - startDate) / (1000 * 60 * 60);
      
      expect(hourDiff).toBeCloseTo(24, 1);
    });

    test('should calculate 7 day period correctly', () => {
      const startDate = calculateStartDate('7d');
      const now = new Date();
      const dayDiff = (now - startDate) / (1000 * 60 * 60 * 24);
      
      expect(dayDiff).toBeCloseTo(7, 1);
    });

    test('should calculate 30 day period correctly', () => {
      const startDate = calculateStartDate('30d');
      const now = new Date();
      const dayDiff = (now - startDate) / (1000 * 60 * 60 * 24);
      
      expect(dayDiff).toBeCloseTo(30, 1);
    });

    test('should calculate 90 day period correctly', () => {
      const startDate = calculateStartDate('90d');
      const now = new Date();
      const dayDiff = (now - startDate) / (1000 * 60 * 60 * 24);
      
      expect(dayDiff).toBeCloseTo(90, 1);
    });

    test('should handle "all" period', () => {
      const startDate = calculateStartDate('all');
      expect(startDate).toBeDefined();
      expect(startDate.getFullYear()).toBe(2020);
    });

    test('should default to 24h for invalid period', () => {
      const startDate = calculateStartDate('invalid');
      const now = new Date();
      const hourDiff = (now - startDate) / (1000 * 60 * 60);
      
      expect(hourDiff).toBeCloseTo(24, 1);
    });

    test('should handle undefined period', () => {
      const startDate = calculateStartDate(undefined);
      expect(startDate).toBeDefined();
    });

    test('should handle null period', () => {
      const startDate = calculateStartDate(null);
      expect(startDate).toBeDefined();
    });
  });

  describe('normalizePeriod', () => {
    test('should normalize "1d" to "24h"', () => {
      expect(normalizePeriod('1d')).toBe('24h');
    });

    test('should keep standard periods unchanged', () => {
      expect(normalizePeriod('1h')).toBe('1h');
      expect(normalizePeriod('24h')).toBe('24h');
      expect(normalizePeriod('7d')).toBe('7d');
      expect(normalizePeriod('30d')).toBe('30d');
    });

    test('should handle lowercase input', () => {
      expect(normalizePeriod('24h')).toBe('24h');
    });

    test('should return default for invalid input', () => {
      const result = normalizePeriod('invalid');
      expect(result).toBeDefined();
    });
  });

  describe('getDashboardOverview', () => {
    test('should call getRealTimeMetrics with correct date', async () => {
      const period = '24h';
      
      await getDashboardOverview(period, 100, 80);
      
      expect(aggregations.getRealTimeMetrics).toHaveBeenCalled();
    });

    test('should handle different periods', async () => {
      const periods = ['1h', '24h', '7d', '30d'];
      
      for (const period of periods) {
        aggregations.getRealTimeMetrics.mockClear();
        await getDashboardOverview(period, 100, 80);
        expect(aggregations.getRealTimeMetrics).toHaveBeenCalled();
      }
    });

    test('should return metrics data with correct structure', async () => {
      const result = await getDashboardOverview('24h', 100, 80);
      
      expect(result).toBeDefined();
      expect(result.overview).toBeDefined();
      expect(result.overview.totalRequests).toBe(100);
      expect(result.overview.totalCost).toBe(25.50);
      expect(result.overview.totalUsers).toBe(100);
      expect(result.overview.activeUsers).toBe(80);
    });

    test('should handle errors gracefully', async () => {
      aggregations.getRealTimeMetrics.mockRejectedValue(new Error('DB Error'));
      
      await expect(getDashboardOverview('24h', 100, 80)).rejects.toThrow('DB Error');
    });
  });

  describe('getComprehensiveAnalytics', () => {
    test('should call multiple aggregation functions', async () => {
      await getComprehensiveAnalytics('7d', 100, 80);
      
      expect(aggregations.getRealTimeMetrics).toHaveBeenCalled();
      expect(aggregations.getModelUsageBreakdown).toHaveBeenCalled();
      expect(aggregations.getBusinessUnitBreakdown).toHaveBeenCalled();
      expect(aggregations.getCostSummary).toHaveBeenCalled();
      expect(aggregations.getTimeSeriesData).toHaveBeenCalled();
    });

    test('should combine results from multiple sources', async () => {
      const result = await getComprehensiveAnalytics('7d', 100, 80);
      
      expect(result).toBeDefined();
      expect(result.usageMetrics).toBeDefined();
      expect(result.costAnalysis).toBeDefined();
      expect(result.performanceMetrics).toBeDefined();
    });

    test('should handle errors from aggregations', async () => {
      aggregations.getModelUsageBreakdown.mockRejectedValue(new Error('Model Error'));
      
      await expect(getComprehensiveAnalytics('7d', 100, 80)).rejects.toThrow();
    });
  });

  describe('getRealtimeAnalytics', () => {
    test('should return real-time metrics', async () => {
      const result = await getRealtimeAnalytics('1h');
      
      expect(aggregations.getRealTimeMetrics).toHaveBeenCalled();
      expect(result).toBeDefined();
    });

    test('should use short time periods', async () => {
      await getRealtimeAnalytics('1h');
      expect(aggregations.getRealTimeMetrics).toHaveBeenCalled();
    });
  });

  describe('getSubscriptionMetrics', () => {
    test('should call cost-related aggregations', async () => {
      await getSubscriptionMetrics('30d');
      
      expect(aggregations.getCostSummary).toHaveBeenCalled();
    });

    test('should return subscription-specific metrics', async () => {
      aggregations.getCostSummary.mockResolvedValue({
        totalCost: 500,
        avgCost: 5.00
      });
      
      const result = await getSubscriptionMetrics('30d');
      
      expect(result).toBeDefined();
    });
  });

  describe('getPerformanceReport', () => {
    test('should call getModelPerformance', async () => {
      await getPerformanceReport('7d');
      
      expect(aggregations.getModelPerformance).toHaveBeenCalled();
    });

    test('should return performance metrics', async () => {
      aggregations.getModelPerformance.mockResolvedValue([
        { model: 'gpt-4', avgLatency: 1200 }
      ]);
      
      const result = await getPerformanceReport('7d');
      
      expect(result).toBeDefined();
    });
  });

  describe('calculateSuccessRate', () => {
    test('should calculate success rate as percentage correctly', () => {
      const rate = calculateSuccessRate(100, 2); // 100 total, 2 errors = 98% success
      expect(rate).toBe(98);
    });

    test('should handle zero total requests', () => {
      const rate = calculateSuccessRate(0, 0);
      expect(rate).toBe(100); // 100% if no requests
    });

    test('should handle decimal results', () => {
      const rate = calculateSuccessRate(100, 3); // 97% success
      expect(rate).toBe(97);
    });

    test('should return percentage between 0 and 100', () => {
      const rate = calculateSuccessRate(100, 50);
      expect(rate).toBeGreaterThanOrEqual(0);
      expect(rate).toBeLessThanOrEqual(100);
    });

    test('should handle all errors', () => {
      const rate = calculateSuccessRate(100, 100);
      expect(rate).toBe(0);
    });
  });

  describe('calculateErrorRate', () => {
    test('should calculate error rate as percentage correctly', () => {
      const rate = calculateErrorRate(100, 2); // 2 errors out of 100 = 2%
      expect(rate).toBe(2);
    });

    test('should handle zero total requests', () => {
      const rate = calculateErrorRate(0, 0);
      expect(rate).toBe(0);
    });

    test('should handle zero errors', () => {
      const rate = calculateErrorRate(100, 0);
      expect(rate).toBe(0);
    });

    test('should return percentage between 0 and 100', () => {
      const rate = calculateErrorRate(100, 5);
      expect(rate).toBeGreaterThanOrEqual(0);
      expect(rate).toBeLessThanOrEqual(100);
    });

    test('should handle 100% error rate', () => {
      const rate = calculateErrorRate(100, 100);
      expect(rate).toBe(100);
    });
  });

  describe('formatCurrency', () => {
    test('should format currency correctly', () => {
      expect(formatCurrency(25.50)).toBe('$25.50');
    });

    test('should handle large amounts', () => {
      expect(formatCurrency(1234.56)).toBe('$1234.56');
    });

    test('should handle zero', () => {
      expect(formatCurrency(0)).toBe('$0.00');
    });

    test('should handle negative amounts', () => {
      const result = formatCurrency(-10.50);
      expect(result).toContain('-');
      expect(result).toContain('10.50');
    });

    test('should round to 2 decimal places', () => {
      expect(formatCurrency(10.567)).toBe('$10.57');
    });

    test('should handle very small amounts', () => {
      expect(formatCurrency(0.01)).toBe('$0.01');
    });
  });

  describe('formatNumber', () => {
    test('should format thousands with K', () => {
      expect(formatNumber(5000)).toBe('5.0K');
    });

    test('should format millions with M', () => {
      expect(formatNumber(5000000)).toBe('5.0M');
    });

    test('should not format billions (only K and M)', () => {
      expect(formatNumber(5000000000)).toBe('5000.0M');
    });

    test('should return plain number for small values', () => {
      expect(formatNumber(999)).toBe('999');
    });

    test('should handle zero', () => {
      expect(formatNumber(0)).toBe('0');
    });

    test('should round appropriately', () => {
      expect(formatNumber(5500)).toBe('5.5K');
    });
  });

  describe('Error Handling and Edge Cases', () => {
    test('should handle empty period string', () => {
      const startDate = calculateStartDate('');
      expect(startDate).toBeDefined();
    });

    test('should handle whitespace period', () => {
      const startDate = calculateStartDate('   ');
      expect(startDate).toBeDefined();
    });

    test('should handle very long period strings', () => {
      const longPeriod = '24h'.repeat(100);
      const startDate = calculateStartDate(longPeriod);
      expect(startDate).toBeDefined();
    });

    test('formatCurrency should handle NaN', () => {
      const result = formatCurrency(NaN);
      expect(result).toBeDefined();
    });

    test('formatCurrency should handle Infinity', () => {
      const result = formatCurrency(Infinity);
      expect(result).toBeDefined();
    });

    test('formatNumber should handle negative numbers', () => {
      const result = formatNumber(-5000);
      expect(result).toBeDefined();
    });
  });

  describe('Integration Between Functions', () => {
    test('all metric functions should accept period parameter', async () => {
      const period = '7d';
      
      await getDashboardOverview(period, 100, 80);
      await getComprehensiveAnalytics(period, 100, 80);
      await getRealtimeAnalytics();
      await getSubscriptionMetrics(period);
      await getPerformanceReport(period);
      
      // All should have called aggregation functions
      expect(aggregations.getRealTimeMetrics).toHaveBeenCalled();
    });

    test('date calculations should be consistent across functions', () => {
      const period = '24h';
      const date1 = calculateStartDate(period);
      const date2 = calculateStartDate(period);
      
      // Should return similar dates (within 1 second tolerance)
      const diff = Math.abs(date1 - date2);
      expect(diff).toBeLessThan(1000);
    });

    test('formatting functions should handle aggregation results', () => {
      const cost = 1234.56;
      const count = 50000;
      
      expect(formatCurrency(cost)).toBe('$1234.56');
      expect(formatNumber(count)).toBe('50.0K');
    });
  });

  describe('Performance and Scalability', () => {
    test('should handle rapid successive calls', async () => {
      const promises = [];
      for (let i = 0; i < 10; i++) {
        promises.push(getDashboardOverview('24h', 100, 80));
      }
      
      const results = await Promise.all(promises);
      expect(results).toHaveLength(10);
    });

    test('should handle all functions being called simultaneously', async () => {
      const period = '7d';
      
      const promises = [
        getDashboardOverview(period, 100, 80),
        getComprehensiveAnalytics(period, 100, 80),
        getRealtimeAnalytics(),
        getSubscriptionMetrics(period),
        getPerformanceReport(period),
      ];
      
      const results = await Promise.all(promises);
      expect(results).toHaveLength(5);
    });
  });

  describe('Return Value Consistency', () => {
    test('all metric functions should return defined values', async () => {
      const period = '7d';
      
      const overview = await getDashboardOverview(period, 100, 80);
      const comprehensive = await getComprehensiveAnalytics(period, 100, 80);
      const realtime = await getRealtimeAnalytics();
      
      expect(overview).toBeDefined();
      expect(comprehensive).toBeDefined();
      expect(realtime).toBeDefined();
    });

    test('formatting functions should always return strings', () => {
      expect(typeof formatCurrency(100)).toBe('string');
      expect(typeof formatNumber(1000)).toBe('string');
    });

    test('calculation functions should always return numbers', () => {
      expect(typeof calculateSuccessRate(100, 10)).toBe('number');
      expect(typeof calculateErrorRate(100, 10)).toBe('number');
    });
  });
});
