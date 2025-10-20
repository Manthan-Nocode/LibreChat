const express = require('express');
const { requireJwtAuth } = require('~/server/middleware');
const { checkAdminOrHigher } = require('~/server/middleware/roles/university');
const { universityIpLimiter, universityUserLimiter } = require('~/server/middleware/limiters');
const {
  validateGetUsers,
  validateUpdateUser,
  validateToggleUserStatus,
  validateBulkUpdateUsers,
  validateUpdateBudget,
  validateCreateReport,
  validateUpdateSettings
} = require('~/server/middleware/validate/universityValidation');
const {
  getDashboardData,
  getUsersData,
  getAnalyticsData,
  getBudgetsData,
  getSubscriptionData,
  getReportsData,
  getComplianceData,
  getSettingsData,
  updateUserData,
  updateBudgetData,
  updateSettingsData,
  createReport,
  deleteUser,
  toggleUserStatus,
  bulkUpdateUsers,
  exportComplianceLogs,
  exportCompleteCompliance,
  exportAnalyticsData,
  changePlanData,
  downloadInvoice
} = require('~/server/controllers/university');

const router = express.Router();

// Apply rate limiting to all university admin routes
router.use(universityIpLimiter);
router.use(universityUserLimiter);

// Dashboard/Overview routes
router.get('/admin/dashboard', requireJwtAuth, checkAdminOrHigher, getDashboardData);

// User management routes
router.get('/admin/users', requireJwtAuth, checkAdminOrHigher, validateGetUsers, getUsersData);
router.put('/admin/users/:userId', requireJwtAuth, checkAdminOrHigher, validateUpdateUser, updateUserData);
router.delete('/admin/users/:userId', requireJwtAuth, checkAdminOrHigher, validateUpdateUser, deleteUser);
router.patch('/admin/users/:userId/status', requireJwtAuth, checkAdminOrHigher, validateToggleUserStatus, toggleUserStatus);
router.patch('/admin/users/bulk', requireJwtAuth, checkAdminOrHigher, validateBulkUpdateUsers, bulkUpdateUsers);

// Analytics routes
router.get('/admin/analytics', requireJwtAuth, checkAdminOrHigher, getAnalyticsData);
router.get('/admin/analytics/export', requireJwtAuth, checkAdminOrHigher, exportAnalyticsData);

// Budget management routes
router.get('/admin/budgets', requireJwtAuth, checkAdminOrHigher, getBudgetsData);
router.put('/admin/budgets/:departmentId', requireJwtAuth, checkAdminOrHigher, validateUpdateBudget, updateBudgetData);

// Subscription/Financial management routes
router.get('/admin/subscription', requireJwtAuth, checkAdminOrHigher, getSubscriptionData);
router.post('/admin/subscription/change-plan', requireJwtAuth, checkAdminOrHigher, changePlanData);
router.get('/admin/subscription/invoices/:invoiceId/download', requireJwtAuth, checkAdminOrHigher, downloadInvoice);

// Reports routes
router.get('/admin/reports', requireJwtAuth, checkAdminOrHigher, getReportsData);
router.post('/admin/reports', requireJwtAuth, checkAdminOrHigher, validateCreateReport, createReport);

// Compliance routes
router.get('/admin/compliance', requireJwtAuth, checkAdminOrHigher, getComplianceData);
router.get('/admin/compliance/export', requireJwtAuth, checkAdminOrHigher, exportComplianceLogs);
router.post('/admin/compliance/export-all', requireJwtAuth, checkAdminOrHigher, exportCompleteCompliance);

// Settings routes
router.get('/admin/settings', requireJwtAuth, checkAdminOrHigher, getSettingsData);
router.put('/admin/settings', requireJwtAuth, checkAdminOrHigher, validateUpdateSettings, updateSettingsData);

module.exports = router;