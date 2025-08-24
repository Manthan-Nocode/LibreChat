const express = require('express');
const { requireJwtAuth } = require('~/server/middleware');
const { checkAdminOrHigher } = require('~/server/middleware/roles/university');
const {
  getDashboardData,
  getUsersData,
  getAnalyticsData,
  getBudgetsData,
  getReportsData,
  getComplianceData,
  getSettingsData,
  updateUserData,
  updateBudgetData,
  updateSettingsData,
  createReport,
  deleteUser,
  toggleUserStatus,
  bulkUpdateUsers
} = require('~/server/controllers/university');

const router = express.Router();

// Dashboard/Overview routes
router.get('/admin/dashboard', requireJwtAuth, checkAdminOrHigher, getDashboardData);

// User management routes
router.get('/admin/users', requireJwtAuth, checkAdminOrHigher, getUsersData);
router.put('/admin/users/:userId', requireJwtAuth, checkAdminOrHigher, updateUserData);
router.delete('/admin/users/:userId', requireJwtAuth, checkAdminOrHigher, deleteUser);
router.patch('/admin/users/:userId/status', requireJwtAuth, checkAdminOrHigher, toggleUserStatus);
router.patch('/admin/users/bulk', requireJwtAuth, checkAdminOrHigher, bulkUpdateUsers);

// Analytics routes
router.get('/admin/analytics', requireJwtAuth, checkAdminOrHigher, getAnalyticsData);

// Budget management routes
router.get('/admin/budgets', requireJwtAuth, checkAdminOrHigher, getBudgetsData);
router.put('/admin/budgets/:departmentId', requireJwtAuth, checkAdminOrHigher, updateBudgetData);

// Reports routes
router.get('/admin/reports', requireJwtAuth, checkAdminOrHigher, getReportsData);
router.post('/admin/reports', requireJwtAuth, checkAdminOrHigher, createReport);

// Compliance routes
router.get('/admin/compliance', requireJwtAuth, checkAdminOrHigher, getComplianceData);

// Settings routes
router.get('/admin/settings', requireJwtAuth, checkAdminOrHigher, getSettingsData);
router.put('/admin/settings', requireJwtAuth, checkAdminOrHigher, updateSettingsData);

module.exports = router;