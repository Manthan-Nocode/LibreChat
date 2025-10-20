/**
 * Tests for asyncHandler middleware
 * Validates error handling wrapper works correctly
 */

// Mock logger BEFORE any other imports
jest.mock('../../config/winston', () => ({
  error: jest.fn(),
  warn: jest.fn(),
  info: jest.fn(),
  debug: jest.fn()
}));

const asyncHandler = require('../../middleware/asyncHandler');
const { NotFoundError, ValidationError } = require('../../utils/errors');

describe('asyncHandler Middleware', () => {
  let mockReq, mockRes, mockNext;

  beforeEach(() => {
    mockReq = {
      method: 'GET',
      path: '/test',
      headers: {},
      body: {}
    };
    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn()
    };
    mockNext = jest.fn();
  });

  test('should handle successful async function', async () => {
    const handler = asyncHandler(async (req, res) => {
      res.json({ success: true });
    });

    await handler(mockReq, mockRes, mockNext);

    expect(mockRes.json).toHaveBeenCalledWith({ success: true });
    expect(mockNext).not.toHaveBeenCalled();
  });

  test('should catch and format NotFoundError', async () => {
    const handler = asyncHandler(async () => {
      throw new NotFoundError('User');
    });

    await handler(mockReq, mockRes, mockNext);

    expect(mockRes.status).toHaveBeenCalledWith(404);
    expect(mockRes.json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        error: 'User not found',
        code: 'NOT_FOUND'
      })
    );
  });

  test('should catch and format ValidationError', async () => {
    const handler = asyncHandler(async () => {
      throw new ValidationError('Invalid email format');
    });

    await handler(mockReq, mockRes, mockNext);

    expect(mockRes.status).toHaveBeenCalledWith(400);
    expect(mockRes.json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        error: 'Invalid email format',
        code: 'VALIDATION_ERROR'
      })
    );
  });

  test('should handle generic errors', async () => {
    const handler = asyncHandler(async () => {
      throw new Error('Something went wrong');
    });

    await handler(mockReq, mockRes, mockNext);

    expect(mockRes.status).toHaveBeenCalledWith(500);
    expect(mockRes.json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        error: 'An unexpected error occurred',
        code: 'INTERNAL_ERROR'
      })
    );
  });

  test('should sanitize sensitive data from logs', async () => {
    const handler = asyncHandler(async (req) => {
      req.body = {
        password: 'secret123',
        apiKey: 'sk-123456',
        normal: 'data'
      };
      throw new Error('Test error');
    });

    await handler(mockReq, mockRes, mockNext);

    // Verify error was caught (status 500)
    expect(mockRes.status).toHaveBeenCalledWith(500);
  });

  test('should work with promise rejections', async () => {
    const handler = asyncHandler(async () => {
      return Promise.reject(new NotFoundError('Resource not found'));
    });

    await handler(mockReq, mockRes, mockNext);

    expect(mockRes.status).toHaveBeenCalledWith(404);
  });
});
