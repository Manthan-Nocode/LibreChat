/**
 * Graceful Error Handling Utilities
 * Allows partial success when some operations fail
 * 
 * @module utils/gracefulHandler
 */

const logger = require('../config/winston');

/**
 * Execute multiple async operations with graceful failure handling
 * If one operation fails, others still execute and return fallback values
 * 
 * @param {Array<{name: string, fn: Function, fallback: any}>} operations - Operations to execute
 * @returns {Promise<Object>} Results object with success/failure status
 * 
 * @example
 * const result = await gracefulExecute([
 *   { 
 *     name: 'users', 
 *     fn: () => User.find(), 
 *     fallback: [] 
 *   },
 *   { 
 *     name: 'usage', 
 *     fn: () => Usage.aggregate([...]), 
 *     fallback: { total: 0 } 
 *   }
 * ]);
 * // Returns: { users: [...], usage: { total: 0 }, warnings: ['usage failed'] }
 */
async function gracefulExecute(operations) {
  const results = {};
  const warnings = [];
  const errors = [];

  await Promise.all(
    operations.map(async ({ name, fn, fallback, critical = false }) => {
      try {
        results[name] = await fn();
        logger.debug(`✅ ${name} succeeded`);
      } catch (error) {
        logger.warn(`⚠️ ${name} failed:`, {
          error: error.message,
          stack: error.stack,
          fallback: typeof fallback
        });
        
        results[name] = fallback;
        warnings.push(`${name} data unavailable`);
        
        // Track critical failures
        if (critical) {
          errors.push({
            operation: name,
            error: error.message
          });
        }
      }
    })
  );

  return { 
    ...results, 
    warnings: warnings.length > 0 ? warnings : undefined,
    errors: errors.length > 0 ? errors : undefined,
    partial: warnings.length > 0
  };
}

/**
 * Retry async operation with exponential backoff
 * Useful for transient failures (network, database)
 * 
 * @param {Function} fn - Async function to retry
 * @param {number} maxRetries - Maximum retry attempts
 * @param {number} initialDelay - Initial delay in ms
 * @param {number} maxDelay - Maximum delay in ms
 * @returns {Promise<any>} Function result
 * 
 * @example
 * const data = await retryWithBackoff(
 *   () => fetchDataFromAPI(),
 *   3,  // max 3 retries
 *   1000  // start with 1 second delay
 * );
 */
async function retryWithBackoff(
  fn, 
  maxRetries = 3, 
  initialDelay = 1000,
  maxDelay = 10000
) {
  let lastError;

  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      
      if (attempt < maxRetries - 1) {
        const delay = Math.min(
          initialDelay * Math.pow(2, attempt),
          maxDelay
        );
        
        logger.warn(`Retry attempt ${attempt + 1}/${maxRetries} after ${delay}ms`, {
          error: error.message,
          attempt: attempt + 1,
          maxRetries
        });
        
        await new Promise(resolve => setTimeout(resolve, delay));
      }
    }
  }

  // All retries failed
  logger.error(`All ${maxRetries} retry attempts failed`, {
    error: lastError.message,
    stack: lastError.stack
  });
  
  throw lastError;
}

/**
 * Timeout wrapper for async operations
 * Prevents operations from hanging indefinitely
 * 
 * @param {Function} fn - Async function to execute
 * @param {number} timeoutMs - Timeout in milliseconds
 * @param {string} operationName - Name for logging
 * @returns {Promise<any>} Function result
 * 
 * @example
 * const data = await withTimeout(
 *   () => slowDatabaseQuery(),
 *   5000,  // 5 second timeout
 *   'database query'
 * );
 */
async function withTimeout(fn, timeoutMs, operationName = 'operation') {
  return Promise.race([
    fn(),
    new Promise((_, reject) =>
      setTimeout(
        () => reject(new Error(`${operationName} timed out after ${timeoutMs}ms`)),
        timeoutMs
      )
    )
  ]);
}

/**
 * Safe JSON parse with fallback
 * Prevents crashes from invalid JSON
 * 
 * @param {string} jsonString - JSON string to parse
 * @param {any} fallback - Fallback value if parse fails
 * @returns {any} Parsed object or fallback
 */
function safeJSONParse(jsonString, fallback = {}) {
  try {
    return JSON.parse(jsonString);
  } catch (error) {
    logger.warn('JSON parse failed, using fallback', {
      error: error.message,
      input: jsonString?.substring(0, 100)
    });
    return fallback;
  }
}

/**
 * Safe async map with error handling
 * Maps over array with async function, collecting errors instead of throwing
 * 
 * @param {Array} array - Array to map over
 * @param {Function} asyncFn - Async function to apply
 * @returns {Promise<{results: Array, errors: Array}>} Results and errors
 */
async function safeAsyncMap(array, asyncFn) {
  const results = [];
  const errors = [];
  
  await Promise.all(
    array.map(async (item, index) => {
      try {
        const result = await asyncFn(item, index);
        results.push(result);
      } catch (error) {
        errors.push({
          index,
          item,
          error: error.message
        });
        logger.warn(`safeAsyncMap: Error processing item ${index}`, {
          error: error.message,
          item
        });
      }
    })
  );
  
  return { results, errors };
}

module.exports = {
  gracefulExecute,
  retryWithBackoff,
  withTimeout,
  safeJSONParse,
  safeAsyncMap
};
