const AuditService = require('../services/AuditService');
const { logger } = require('@librechat/data-schemas');

/**
 * Audit Middleware
 * Automatically logs actions for protected routes
 */
const auditMiddleware = (options = {}) => {
  const {
    resourceType,
    action,
    getResourceId = (req) => req.params.id || req.body._id,
    getDescription = (req, res) => `${action} on ${resourceType}`,
    getMetadata = (req) => ({}),
    logSuccess = true,
    logFailure = true
  } = options;

  return async (req, res, next) => {
    // Store original send method
    const originalSend = res.send;
    const originalJson = res.json;
    
    // Wrap response methods to capture result
    res.send = function(data) {
      handleResponse.call(this, data, 'send');
      return originalSend.call(this, data);
    };
    
    res.json = function(data) {
      handleResponse.call(this, data, 'json');
      return originalJson.call(this, data);
    };

    function handleResponse(data, method) {
      // Only log if response hasn't been sent yet
      if (!this.headersSent) {
        const isSuccess = this.statusCode < 400;
        
        if ((isSuccess && logSuccess) || (!isSuccess && logFailure)) {
          try {
            const logData = {
              userId: req.user.id,
              userEmail: req.user.email,
              userRole: req.user.role,
              action: action || getActionFromMethod(req.method),
              resourceType: resourceType || getResourceTypeFromPath(req.path),
              resourceId: getResourceId ? getResourceId(req) : null,
              description: getDescription(req, this),
              ipAddress: getClientIP(req),
              userAgent: req.get('User-Agent'),
              sessionId: req.sessionID,
              result: isSuccess ? 'SUCCESS' : 'FAILURE',
              errorMessage: !isSuccess ? (data.message || 'Request failed') : null,
              severity: getSeverityFromStatus(this.statusCode),
              metadata: {
                ...getMetadata(req),
                method: req.method,
                path: req.path,
                statusCode: this.statusCode,
                responseTime: Date.now() - req.startTime
              }
            };

            // Don't wait for audit log to complete
            AuditService.logAction(logData).catch(err => {
              logger.error('Failed to create audit log:', err);
            });
          } catch (error) {
            logger.error('Audit middleware error:', error);
          }
        }
      }
    }

    next();
  };
};

// Helper functions
function getActionFromMethod(method) {
  const actionMap = {
    'GET': 'ACCESS',
    'POST': 'CREATE',
    'PUT': 'UPDATE',
    'PATCH': 'UPDATE',
    'DELETE': 'DELETE'
  };
  return actionMap[method] || 'ACCESS';
}

function getResourceTypeFromPath(path) {
  if (path.includes('/user')) return 'USER';
  if (path.includes('/department')) return 'DEPARTMENT';
  if (path.includes('/budget')) return 'BUDGET';
  if (path.includes('/api')) return 'API_ENDPOINT';
  return 'SYSTEM';
}

function getClientIP(req) {
  return req.headers['x-forwarded-for'] || 
         req.headers['x-real-ip'] || 
         req.connection.remoteAddress || 
         req.socket.remoteAddress || 
         req.connection.socket.remoteAddress;
}

function getSeverityFromStatus(statusCode) {
  if (statusCode >= 500) return 'HIGH';
  if (statusCode >= 400) return 'MEDIUM';
  return 'LOW';
}

// Pre-configured middleware for common actions
const auditUserAction = (action) => auditMiddleware({
  resourceType: 'USER',
  action,
  getResourceId: (req) => req.params.userId || req.body.userId,
  getDescription: (req, res) => `${action} user ${req.body.email || req.params.userId}`
});

const auditDepartmentAction = (action) => auditMiddleware({
  resourceType: 'DEPARTMENT',
  action,
  getResourceId: (req) => req.params.departmentId || req.body._id,
  getDescription: (req, res) => `${action} department ${req.body.name || req.params.departmentId}`
});

const auditBudgetAction = (action) => auditMiddleware({
  resourceType: 'BUDGET',
  action,
  getResourceId: (req) => req.params.budgetId || req.body._id,
  getDescription: (req, res) => `${action} budget for department ${req.body.department || req.params.departmentId}`,
  getMetadata: (req) => ({
    amount: req.body.amount,
    period: req.body.period
  })
});

const auditSystemAction = (action) => auditMiddleware({
  resourceType: 'SYSTEM',
  action,
  getDescription: (req, res) => `${action} system configuration`
});

// Login audit middleware
const auditLogin = (req, res, next) => {
  const originalSend = res.send;
  const originalJson = res.json;
  
  res.send = function(data) {
    handleLoginResponse.call(this, data, 'send');
    return originalSend.call(this, data);
  };
  
  res.json = function(data) {
    handleLoginResponse.call(this, data, 'json');
    return originalJson.call(this, data);
  };

  function handleLoginResponse(data, method) {
    if (!this.headersSent) {
      const isSuccess = this.statusCode === 200;
      const user = req.body.email || req.user;
      
      if (user) {
        AuditService.logLoginAttempt(
          req.user || { email: user, _id: 'temp' },
          isSuccess,
          getClientIP(req),
          req.get('User-Agent'),
          req.sessionID,
          isSuccess ? null : (data.message || 'Login failed')
        ).catch(err => {
          logger.error('Failed to log login attempt:', err);
        });
      }
    }
  }

  next();
};

module.exports = {
  auditMiddleware,
  auditUserAction,
  auditDepartmentAction,
  auditBudgetAction,
  auditSystemAction,
  auditLogin
};