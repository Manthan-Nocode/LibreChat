const { SystemRoles } = require('librechat-data-provider');

/**
 * University Role Mapping Service
 * Provides centralized role management and permission checking
 */
class RoleService {
  // University-specific role mappings
  static UNIVERSITY_ROLES = {
    SUPER_ADMIN: {
      systemRole: SystemRoles.ADMIN,
      level: 100,
      permissions: [
        'user:create',
        'user:read',
        'user:update',
        'user:delete',
        'user:manage_roles',
        'department:create',
        'department:read',
        'department:update',
        'department:delete',
        'department:manage',
        'budget:create',
        'budget:read',
        'budget:update',
        'budget:delete',
        'budget:approve',
        'api:read',
        'api:manage',
        'system:configure',
        'audit:read',
        'compliance:manage'
      ]
    },
    UNIVERSITY_ADMIN: {
      systemRole: SystemRoles.ADMIN,
      level: 90,
      permissions: [
        'user:create',
        'user:read',
        'user:update',
        'user:delete',
        'department:create',
        'department:read',
        'department:update',
        'department:manage',
        'budget:create',
        'budget:read',
        'budget:update',
        'budget:approve',
        'api:read',
        'audit:read'
      ]
    },
    DEPARTMENT_ADMIN: {
      systemRole: SystemRoles.USER,
      level: 80,
      permissions: [
        'user:read',
        'user:update', // Only department users
        'department:read',
        'department:update', // Only own department
        'budget:read',
        'budget:update', // Only own department budgets
        'api:read'
      ]
    },
    DEPARTMENT_MANAGER: {
      systemRole: SystemRoles.USER,
      level: 70,
      permissions: [
        'user:read',
        'department:read',
        'budget:read',
        'api:read'
      ]
    },
    FACULTY: {
      systemRole: SystemRoles.USER,
      level: 50,
      permissions: [
        'user:read',
        'api:read'
      ]
    },
    STUDENT: {
      systemRole: SystemRoles.USER,
      level: 10,
      permissions: [
        'user:read', // Only own profile
        'api:read'   // Limited API access
      ]
    }
  };

  /**
   * Get role configuration
   */
  static getRoleConfig(role) {
    return this.UNIVERSITY_ROLES[role] || this.UNIVERSITY_ROLES.STUDENT;
  }

  /**
   * Check if user has specific permission
   */
  static hasPermission(userRole, permission) {
    const roleConfig = this.getRoleConfig(userRole);
    return roleConfig.permissions.includes(permission);
  }

  /**
   * Check if user has any of the specified permissions
   */
  static hasAnyPermission(userRole, permissions) {
    const roleConfig = this.getRoleConfig(userRole);
    return permissions.some(perm => roleConfig.permissions.includes(perm));
  }

  /**
   * Check if user has all specified permissions
   */
  static hasAllPermissions(userRole, permissions) {
    const roleConfig = this.getRoleConfig(userRole);
    return permissions.every(perm => roleConfig.permissions.includes(perm));
  }

  /**
   * Check role hierarchy (is userRole >= requiredRole)
   */
  static isRoleAtLeast(userRole, requiredRole) {
    const userLevel = this.getRoleConfig(userRole).level;
    const requiredLevel = this.getRoleConfig(requiredRole).level;
    return userLevel >= requiredLevel;
  }

  /**
   * Get all available roles
   */
  static getAvailableRoles() {
    return Object.keys(this.UNIVERSITY_ROLES);
  }

  /**
   * Get roles by level (min and max)
   */
  static getRolesByLevel(minLevel = 0, maxLevel = 100) {
    return Object.entries(this.UNIVERSITY_ROLES)
      .filter(([_, config]) => config.level >= minLevel && config.level <= maxLevel)
      .map(([role]) => role);
  }

  /**
   * Check if user can manage department
   */
  static canManageDepartment(userRole, userDepartment, targetDepartment) {
    // Super admins can manage all departments
    if (this.isRoleAtLeast(userRole, 'SUPER_ADMIN')) {
      return true;
    }

    // University admins can manage departments within their scope
    if (this.isRoleAtLeast(userRole, 'UNIVERSITY_ADMIN')) {
      return true;
    }

    // Department roles can only manage their own department
    if (this.isRoleAtLeast(userRole, 'DEPARTMENT_ADMIN')) {
      return userDepartment === targetDepartment;
    }

    return false;
  }

  /**
   * Check if user can manage target user
   */
  static canManageUser(currentUserRole, currentUserDepartment, targetUserRole, targetUserDepartment) {
    // Can't manage super admins unless you're a super admin
    if (targetUserRole === 'SUPER_ADMIN' && currentUserRole !== 'SUPER_ADMIN') {
      return false;
    }

    // Super admins can manage everyone
    if (currentUserRole === 'SUPER_ADMIN') {
      return true;
    }

    // University admins can manage non-super admins
    if (currentUserRole === 'UNIVERSITY_ADMIN' && targetUserRole !== 'SUPER_ADMIN') {
      return true;
    }

    // Department admins can manage users in their department
    if (currentUserRole === 'DEPARTMENT_ADMIN') {
      return currentUserDepartment === targetUserDepartment &&
             !this.isRoleAtLeast(targetUserRole, 'UNIVERSITY_ADMIN');
    }

    return false;
  }

  /**
   * Check if user can approve budget
   */
  static canApproveBudget(userRole, userDepartment, budgetDepartment, budgetAmount) {
    // Super admins can approve any budget
    if (currentUserRole === 'SUPER_ADMIN') {
      return true;
    }

    // University admins can approve large budgets
    if (currentUserRole === 'UNIVERSITY_ADMIN') {
      return true;
    }

    // Department admins can approve department budgets under certain thresholds
    if (currentUserRole === 'DEPARTMENT_ADMIN') {
      return userDepartment === budgetDepartment && budgetAmount < 10000;
    }

    return false;
  }

  /**
   * Validate role transition
   */
  static isValidRoleTransition(fromRole, toRole, changedByRole) {
    // Only super admins can create/modify super admins
    if (toRole === 'SUPER_ADMIN' && changedByRole !== 'SUPER_ADMIN') {
      return false;
    }

    // University admins can manage roles below them
    if (changedByRole === 'UNIVERSITY_ADMIN') {
      return !this.isRoleAtLeast(toRole, 'UNIVERSITY_ADMIN');
    }

    // Department admins can manage department-level roles
    if (changedByRole === 'DEPARTMENT_ADMIN') {
      return !this.isRoleAtLeast(toRole, 'DEPARTMENT_ADMIN');
    }

    return false;
  }

  /**
   * Get user-friendly role display name
   */
  static getRoleDisplayName(role) {
    const displayNames = {
      SUPER_ADMIN: 'Super Administrator',
      UNIVERSITY_ADMIN: 'University Administrator',
      DEPARTMENT_ADMIN: 'Department Administrator',
      DEPARTMENT_MANAGER: 'Department Manager',
      FACULTY: 'Faculty Member',
      STUDENT: 'Student'
    };

    return displayNames[role] || role;
  }

  /**
   * Middleware for role-based access control
   */
  static requirePermission(permission) {
    return (req, res, next) => {
      if (!req.user) {
        return res.status(401).json({ message: 'Authentication required' });
      }

      if (!this.hasPermission(req.user.role, permission)) {
        return res.status(403).json({ 
          message: 'Insufficient permissions',
          required: permission,
          userRole: req.user.role
        });
      }

      next();
    };
  }

  /**
   * Middleware for role hierarchy check
   */
  static requireRole(minRole) {
    return (req, res, next) => {
      if (!req.user) {
        return res.status(401).json({ message: 'Authentication required' });
      }

      if (!this.isRoleAtLeast(req.user.role, minRole)) {
        return res.status(403).json({ 
          message: 'Insufficient role level',
          required: minRole,
          userRole: req.user.role
        });
      }

      next();
    };
  }

  /**
   * Middleware for department access control
   */
  static requireDepartmentAccess() {
    return (req, res, next) => {
      if (!req.user) {
        return res.status(401).json({ message: 'Authentication required' });
      }

      const departmentId = req.params.departmentId || req.body.department;
      
      if (!this.canManageDepartment(req.user.role, req.user.department, departmentId)) {
        return res.status(403).json({ 
          message: 'Cannot access this department',
          userDepartment: req.user.department,
          targetDepartment: departmentId
        });
      }

      next();
    };
  }
}

module.exports = RoleService;