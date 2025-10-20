/**
 * ⚠️ DEPRECATED: University models have been migrated to Company models
 * 
 * This folder has been deprecated as of October 6, 2025.
 * All University models have been renamed and migrated to the Company models.
 * 
 * MIGRATION PATH:
 * - UniversityUsage → CompanyUsage
 * - UniversityQuota → CompanyQuota
 * - UniversityBudget → CompanyBudget
 * - UniversityAudit → CompanyAudit
 * - UniversityViolation → CompanyViolation
 * - UniversityPolicy → CompanyPolicy
 * - UniversitySettings → CompanySettings
 * 
 * INSTEAD OF:
 *   const { UniversityUsage } = require('~/models/university');
 * 
 * USE THIS:
 *   const { CompanyUsage } = require('~/models/company');
 * 
 * ARCHIVED LOCATION:
 *   api/models/university_archived_2025_10_06/ (backup of old models)
 *   api/models/university_backup_old/ (previous backup)
 * 
 * For backward compatibility, this index file redirects to Company models.
 */

// Redirect all imports to Company models
const {
  CompanyUsage,
  CompanyQuota,
  CompanyBudget,
  CompanyAudit,
  CompanyViolation,
  CompanyPolicy,
  CompanyReport,
  CompanySettings,
  CompanyHelpers,
  Company,
  Department
} = require('../company');

// Export with old names for backward compatibility (DEPRECATED)
module.exports = {
  // ⚠️ DEPRECATED: Use CompanyUsage instead
  UniversityUsage: CompanyUsage,
  
  // ⚠️ DEPRECATED: Use CompanyQuota instead
  UniversityQuota: CompanyQuota,
  
  // ⚠️ DEPRECATED: Use CompanyBudget instead
  UniversityBudget: CompanyBudget,
  
  // ⚠️ DEPRECATED: Use CompanyAudit instead
  UniversityAudit: CompanyAudit,
  
  // ⚠️ DEPRECATED: Use CompanyViolation instead
  UniversityViolation: CompanyViolation,
  
  // ⚠️ DEPRECATED: Use CompanyPolicy instead
  UniversityPolicy: CompanyPolicy,
  
  // ⚠️ DEPRECATED: Use CompanyReport instead
  UniversityReport: CompanyReport,
  
  // ⚠️ DEPRECATED: Use CompanySettings instead
  UniversitySettings: CompanySettings,
  
  // ⚠️ DEPRECATED: Use CompanyHelpers instead
  UniversityHelpers: CompanyHelpers,
  
  // ⚠️ DEPRECATED: Use Company instead
  University: Company,
  
  // Department (unchanged)
  Department: Department
};
