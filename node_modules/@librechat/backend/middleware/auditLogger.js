const { CompanyAudit } = require('../models/company');

const auditLoggerMiddleware = async (req, res, next) => {
  // DISABLED - All audit logging now handled by aiActivityTracker in compliance
  next();
};

function shouldLogAuditEvent(req) {
  // DISABLED - All audit logging now handled by aiActivityTracker in compliance
  return false;
}

async function createAuditLog(req, res, responseInfo) {
  try {
    const { method, path, ip, user } = req;
    const { statusCode, responseTime } = responseInfo;

    // Skip if no user (unauthenticated requests)
    if (!user) {
      console.log('[AuditLogger] Skipping - no user authenticated');
      return;
    }

    // Determine action type - Check path carefully!
    let action = 'api_request';
    let resource = 'API';
    let riskLevel = 'low';
    

    
    // Map specific USER actions
    if (path.includes('/auth/login')) {
      action = statusCode === 200 ? 'user_login' : 'login_failed';
      resource = 'Authentication';
      riskLevel = statusCode === 200 ? 'low' : 'medium';
    } else if (path.includes('/auth/logout')) {
      action = 'user_logout';
      resource = 'Authentication';
    } else if (path.includes('/auth/register')) {
      action = statusCode === 200 ? 'user_registered' : 'registration_failed';
      resource = 'Authentication';
      riskLevel = 'medium';
    } else if (path.includes('/ask') || path.includes('/chat') || path.includes('/messages')) {
      action = 'ai_model_used';
      resource = 'AI Model Usage';
      riskLevel = 'low';
    } else if (path.includes('/Company/admin/users')) {
      action = method === 'POST' ? 'user_created' : method === 'PUT' ? 'user_updated' : 'user_deleted';
      resource = 'User Management';
      riskLevel = 'high';
    } else if (path.includes('/Company/admin/settings')) {
      action = 'settings_changed';
      resource = 'System Configuration';
      riskLevel = 'high';
    } else if (path.includes('/Company/admin/subscription')) {
      action = 'subscription_changed';
      resource = 'Subscription Management';
      riskLevel = 'high';
    } else if (path.includes('/files')) {
      action = method === 'POST' ? 'file_uploaded' : method === 'DELETE' ? 'file_deleted' : 'file_accessed';
      resource = 'File Management';
      riskLevel = 'medium';
    } else if (path.includes('/convos')) {
      action = method === 'POST' ? 'conversation_created' : method === 'DELETE' ? 'conversation_deleted' : 'conversation_accessed';
      resource = 'Conversations';
      riskLevel = 'low';
    }
    
    // Determine result
    let result = 'success';
    if (statusCode >= 400) {
      result = statusCode >= 500 ? 'error' : 'failure';
      riskLevel = 'high';
    }
    
    // Create details string
    const details = `${method} ${path} - ${statusCode} (${responseTime}ms)`;
    
    // Map user role to enterprise terminology
    let userRole = 'employee'; // Default to employee
    
    if (user.role === 'ADMIN' || user.role === 'SUPER_ADMIN') {
      userRole = 'admin';
    } else if (user.role === 'C_LEVEL') {
      userRole = 'c_level';
    } else if (user.role === 'MANAGER') {
      userRole = 'manager';
    } else if (user.role === 'EMPLOYEE') {
      userRole = 'employee';
    } 
    // Backward compatibility: detect from email patterns
    else if (user.email && (user.email.includes('manager') || user.email.includes('director'))) {
      userRole = 'manager';
    } else if (user.email && (user.email.includes('ceo') || user.email.includes('cfo') || user.email.includes('cto') || user.email.includes('cdo'))) {
      userRole = 'c_level';
    }
    // Legacy compatibility: map old roles
    else if (user.email && (user.email.includes('faculty') || user.email.includes('prof'))) {
      userRole = 'manager'; // Map old faculty to manager
    } else if (user.email && user.email.includes('student')) {
      userRole = 'employee'; // Map old student to employee
    }
    
    // Create audit log entry
    await CompanyAudit.logEvent({
      action,
      resource,
      result,
      userId: user._id,
      userEmail: user.email,
      userRole,
      ipAddress: ip || req.headers['x-forwarded-for'] || req.connection?.remoteAddress,
      userAgent: req.headers['user-agent'],
      sessionId: req.headers['x-session-id'] || `session_${Date.now()}`,
      details,
      metadata: {
        method,
        path,
        statusCode,
        responseTime,
        timestamp: new Date().toISOString()
      },
      riskLevel,
      department: user.department || 'general'
    });
    
    console.log(`[AuditLogger] Logged: ${user.email} - ${action} - ${resource} - ${result}`);
    
  } catch (error) {
    console.error('[AuditLogger] Error creating audit log:', error);
  }
}

module.exports = auditLoggerMiddleware;