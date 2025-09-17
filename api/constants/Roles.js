const { SystemRoles } = require('librechat-data-provider');

/**
 * University Role Constants
 * Centralized role definitions for consistency across the application
 */
const UniversityRoles = {
  SUPER_ADMIN: 'SUPER_ADMIN',
  UNIVERSITY_ADMIN: 'UNIVERSITY_ADMIN', 
  DEPARTMENT_ADMIN: 'DEPARTMENT_ADMIN',
  DEPARTMENT_MANAGER: 'DEPARTMENT_MANAGER',
  FACULTY: 'FACULTY',
  STUDENT: 'STUDENT'
};

/**
 * Role Level Constants
 * Used for hierarchical role comparisons
 */
const RoleLevels = {
  [UniversityRoles.SUPER_ADMIN]: 100,
  [UniversityRoles.UNIVERSITY_ADMIN]: 90,
  [UniversityRoles.DEPARTMENT_ADMIN]: 80,
  [UniversityRoles.DEPARTMENT_MANAGER]: 70,
  [UniversityRoles.FACULTY]: 50,
  [UniversityRoles.STUDENT]: 10
};

/**
 * Permission Constants
 * Centralized permission definitions
 */
const Permissions = {
  // User permissions
  USER_CREATE: 'user:create',
  USER_READ: 'user:read',
  USER_UPDATE: 'user:update',
  USER_DELETE: 'user:delete',
  USER_MANAGE_ROLES: 'user:manage_roles',
  
  // Department permissions
  DEPARTMENT_CREATE: 'department:create',
  DEPARTMENT_READ: 'department:read',
  DEPARTMENT_UPDATE: 'department:update',
  DEPARTMENT_DELETE: 'department:delete',
  DEPARTMENT_MANAGE: 'department:manage',
  
  // Budget permissions
  BUDGET_CREATE: 'budget:create',
  BUDGET_READ: 'budget:read',
  BUDGET_UPDATE: 'budget:update',
  BUDGET_DELETE: 'budget:delete',
  BUDGET_APPROVE: 'budget:approve',
  
  // API permissions
  API_READ: 'api:read',
  API_MANAGE: 'api:manage',
  
  // System permissions
  SYSTEM_CONFIGURE: 'system:configure',
  
  // Audit permissions
  AUDIT_READ: 'audit:read',
  
  // Compliance permissions
  COMPLIANCE_MANAGE: 'compliance:manage'
};

/**
 * Role Permission Mapping
 * Defines which permissions each role has
 */
const RolePermissions = {
  [UniversityRoles.SUPER_ADMIN]: [
    Permissions.USER_CREATE,
    Permissions.USER_READ,
    Permissions.USER_UPDATE,
    Permissions.USER_DELETE,
    Permissions.USER_MANAGE_ROLES,
    Permissions.DEPARTMENT_CREATE,
    Permissions.DEPARTMENT_READ,
    Permissions.DEPARTMENT_UPDATE,
    Permissions.DEPARTMENT_DELETE,
    Permissions.DEPARTMENT_MANAGE,
    Permissions.BUDGET_CREATE,
    Permissions.BUDGET_READ,
    Permissions.BUDGET_UPDATE,
    Permissions.BUDGET_DELETE,
    Permissions.BUDGET_APPROVE,
    Permissions.API_READ,
    Permissions.API_MANAGE,
    Permissions.SYSTEM_CONFIGURE,
    Permissions.AUDIT_READ,
    Permissions.COMPLIANCE_MANAGE
  ],
  [UniversityRoles.UNIVERSITY_ADMIN]: [
    Permissions.USER_CREATE,
    Permissions.USER_READ,
    Permissions.USER_UPDATE,
    Permissions.USER_DELETE,
    Permissions.DEPARTMENT_CREATE,
    Permissions.DEPARTMENT_READ,
    Permissions.DEPARTMENT_UPDATE,
    Permissions.DEPARTMENT_MANAGE,
    Permissions.BUDGET_CREATE,
    Permissions.BUDGET_READ,
    Permissions.BUDGET_UPDATE,
    Permissions.BUDGET_APPROVE,
    Permissions.API_READ,
    Permissions.AUDIT_READ
  ],
  [UniversityRoles.DEPARTMENT_ADMIN]: [
    Permissions.USER_READ,
    Permissions.USER_UPDATE,
    Permissions.DEPARTMENT_READ,
    Permissions.DEPARTMENT_UPDATE,
    Permissions.BUDGET_READ,
    Permissions.BUDGET_UPDATE,
    Permissions.API_READ
  ],
  [UniversityRoles.DEPARTMENT_MANAGER]: [
    Permissions.USER_READ,
    Permissions.DEPARTMENT_READ,
    Permissions.BUDGET_READ,
    Permissions.API_READ
  ],
  [UniversityRoles.FACULTY]: [
    Permissions.USER_READ,
    Permissions.API_READ
  ],
  [UniversityRoles.STUDENT]: [
    Permissions.USER_READ,
    Permissions.API_READ
  ]
};

/**
 * Utility functions for role checking
 */
const RoleUtils = {
  /**
   * Check if role exists
   */
  isValidRole(role) {
    return Object.values(UniversityRoles).includes(role);
  },

  /**
   * Get role level
   */
  getRoleLevel(role) {
    return RoleLevels[role] || 0;
  },

  /**
   * Check if role1 is at least as high as role2
   */
  isRoleAtLeast(role1, role2) {
    return this.getRoleLevel(role1) >= this.getRoleLevel(role2);
  },

  /**
   * Check if role has specific permission
   */
  hasPermission(role, permission) {
    return RolePermissions[role]?.includes(permission) || false;
  },

  /**
   * Get all permissions for a role
   */
  getRolePermissions(role) {
    return RolePermissions[role] || [];
  },

  /**
   * Get system role equivalent
   */
  getSystemRole(universityRole) {
    const systemRoleMap = {
      [UniversityRoles.SUPER_ADMIN]: SystemRoles.ADMIN,
      [UniversityRoles.UNIVERSITY_ADMIN]: SystemRoles.ADMIN,
      [UniversityRoles.DEPARTMENT_ADMIN]: SystemRoles.USER,
      [UniversityRoles.DEPARTMENT_MANAGER]: SystemRoles.USER,
      [UniversityRoles.FACULTY]: SystemRoles.USER,
      [UniversityRoles.STUDENT]: SystemRoles.USER
    };
    return systemRoleMap[universityRole] || SystemRoles.USER;
  }
};

module.exports = {
  UniversityRoles,
  RoleLevels,
  Permissions,
  RolePermissions,
  RoleUtils
};