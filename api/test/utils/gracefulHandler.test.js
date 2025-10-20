/**
 * Tests for gracefulHandler utilities
 * Validates partial success and retry logic
 */

// Mock logger BEFORE any other imports
jest.mock('../../config/winston', () => ({
  error: jest.fn(),
  warn: jest.fn(),
  info: jest.fn(),
  debug: jest.fn()
}));

const {
  gracefulExecute,
  retryWithBackoff,
  withTimeout,
  safeJSONParse,
  safeAsyncMap
} = require('../../utils/gracefulHandler');

describe('gracefulExecute', () => {
  test('should execute all successful operations', async () => {
    const result = await gracefulExecute([
      { name: 'op1', fn: async () => 'result1', fallback: 'fallback1' },
      { name: 'op2', fn: async () => 'result2', fallback: 'fallback2' }
    ]);

    expect(result.op1).toBe('result1');
    expect(result.op2).toBe('result2');
    expect(result.warnings).toBeUndefined();
  });

  test('should use fallback when operation fails', async () => {
    const result = await gracefulExecute([
      { 
        name: 'success', 
        fn: async () => 'good', 
        fallback: 'bad' 
      },
      { 
        name: 'failure', 
        fn: async () => { throw new Error('Failed'); }, 
        fallback: 'fallback' 
      }
    ]);

    expect(result.success).toBe('good');
    expect(result.failure).toBe('fallback');
    expect(result.warnings).toContain('failure data unavailable');
    expect(result.partial).toBe(true);
  });

  test('should track critical failures', async () => {
    const result = await gracefulExecute([
      { 
        name: 'critical', 
        fn: async () => { throw new Error('Critical failure'); }, 
        fallback: null,
        critical: true
      }
    ]);

    expect(result.critical).toBe(null);
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0].operation).toBe('critical');
  });
});

describe('retryWithBackoff', () => {
  test('should succeed on first try', async () => {
    const fn = jest.fn(async () => 'success');
    const result = await retryWithBackoff(fn, 3, 100);

    expect(result).toBe('success');
    expect(fn).toHaveBeenCalledTimes(1);
  });

  test('should retry on failure and succeed', async () => {
    let attempts = 0;
    const fn = jest.fn(async () => {
      attempts++;
      if (attempts < 3) throw new Error('Fail');
      return 'success';
    });

    const result = await retryWithBackoff(fn, 3, 100);

    expect(result).toBe('success');
    expect(fn).toHaveBeenCalledTimes(3);
  });

  test('should throw after max retries', async () => {
    const fn = jest.fn(async () => {
      throw new Error('Always fails');
    });

    await expect(retryWithBackoff(fn, 2, 100)).rejects.toThrow('Always fails');
    expect(fn).toHaveBeenCalledTimes(2);
  });

  test('should use exponential backoff', async () => {
    const fn = jest.fn(async () => {
      throw new Error('Fail');
    });

    const startTime = Date.now();
    await expect(retryWithBackoff(fn, 3, 100, 1000)).rejects.toThrow();
    const duration = Date.now() - startTime;

    // Should take at least 100ms + 200ms = 300ms
    expect(duration).toBeGreaterThanOrEqual(300);
  });
});

describe('withTimeout', () => {
  test('should complete before timeout', async () => {
    const fn = async () => {
      await new Promise(resolve => setTimeout(resolve, 50));
      return 'success';
    };

    const result = await withTimeout(fn, 1000, 'test');
    expect(result).toBe('success');
  });

  test('should timeout slow operations', async () => {
    const fn = async () => {
      await new Promise(resolve => setTimeout(resolve, 1000));
      return 'too slow';
    };

    await expect(withTimeout(fn, 100, 'slow operation')).rejects.toThrow(
      'slow operation timed out after 100ms'
    );
  });
});

describe('safeJSONParse', () => {
  test('should parse valid JSON', () => {
    const result = safeJSONParse('{"key": "value"}');
    expect(result).toEqual({ key: 'value' });
  });

  test('should return fallback for invalid JSON', () => {
    const result = safeJSONParse('invalid json', { default: true });
    expect(result).toEqual({ default: true });
  });

  test('should use empty object as default fallback', () => {
    const result = safeJSONParse('not json');
    expect(result).toEqual({});
  });
});

describe('safeAsyncMap', () => {
  test('should map all items successfully', async () => {
    const { results, errors } = await safeAsyncMap(
      [1, 2, 3],
      async (n) => n * 2
    );

    expect(results).toEqual([2, 4, 6]);
    expect(errors).toEqual([]);
  });

  test('should collect errors without stopping', async () => {
    const { results, errors } = await safeAsyncMap(
      [1, 2, 3],
      async (n) => {
        if (n === 2) throw new Error('Failed at 2');
        return n * 2;
      }
    );

    expect(results).toEqual([2, 6]);
    expect(errors).toHaveLength(1);
    expect(errors[0].index).toBe(1);
    expect(errors[0].item).toBe(2);
  });
});
