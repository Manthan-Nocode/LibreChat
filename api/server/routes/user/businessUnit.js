const express = require('express');
const { logger } = require('@librechat/data-schemas');
const { getAvailableBusinessUnits, isBusinessUnitApprovalRequired } = require('~/server/services/CompanyAssignmentService');
const { updateUser, getUserById } = require('~/models');
const middleware = require('~/server/middleware');

const router = express.Router();

/**
 * GET /api/user/business-units/available
 * Get available business units for the user's company
 */
router.get('/available', middleware.requireJwtAuth, async (req, res) => {
  try {
    const user = await getUserById(req.user.id, 'companyId role');
    
    if (!user || !user.companyId) {
      return res.status(400).json({ 
        success: false, 
        message: 'User not associated with a company' 
      });
    }

    const businessUnits = await getAvailableBusinessUnits(user.companyId);
    const approvalRequired = await isBusinessUnitApprovalRequired(user.companyId, user.role);

    res.json({
      success: true,
      data: {
        businessUnits,
        approvalRequired,
        allowCustom: true // Could be made configurable per company
      }
    });

  } catch (error) {
    logger.error('[BusinessUnit] Error getting available business units:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Failed to get available business units' 
    });
  }
});

/**
 * POST /api/user/business-units/select
 * Select or request business unit assignment
 */
router.post('/select', middleware.requireJwtAuth, async (req, res) => {
  try {
    const { businessUnit, customBusinessUnit } = req.body;
    
    if (!businessUnit && !customBusinessUnit) {
      return res.status(400).json({
        success: false,
        message: 'Business unit selection is required'
      });
    }

    const user = await getUserById(req.user.id, 'companyId role businessUnit');
    
    if (!user || !user.companyId) {
      return res.status(400).json({ 
        success: false, 
        message: 'User not associated with a company' 
      });
    }

    const selectedBusinessUnit = customBusinessUnit || businessUnit;
    const approvalRequired = await isBusinessUnitApprovalRequired(user.companyId, user.role);

    const updateData = {
      businessUnit: selectedBusinessUnit,
      businessUnitRequestedAt: new Date(),
      updatedAt: new Date()
    };

    if (approvalRequired) {
      // Requires approval - set pending status
      updateData.businessUnitStatus = 'pending_approval';
      updateData.businessUnitApprovedAt = null;
      updateData.businessUnitApprovedBy = null;
      
      logger.info(`[BusinessUnit] User ${user.email} requested business unit: ${selectedBusinessUnit} - Pending approval`);
    } else {
      // Auto-approved - set approved status
      updateData.businessUnitStatus = 'approved';
      updateData.businessUnitApprovedAt = new Date();
      updateData.businessUnitApprovedBy = null; // System approved
      
      logger.info(`[BusinessUnit] User ${user.email} assigned business unit: ${selectedBusinessUnit} - Auto-approved`);
    }

    await updateUser(req.user.id, updateData);

    res.json({
      success: true,
      data: {
        businessUnit: selectedBusinessUnit,
        status: approvalRequired ? 'pending_approval' : 'approved',
        approvalRequired,
        message: approvalRequired 
          ? 'Business unit selection submitted for approval. You will be notified when approved.'
          : 'Business unit assigned successfully!'
      }
    });

  } catch (error) {
    logger.error('[BusinessUnit] Error selecting business unit:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Failed to select business unit' 
    });
  }
});

/**
 * GET /api/user/business-units/status
 * Get current business unit assignment status
 */
router.get('/status', middleware.requireJwtAuth, async (req, res) => {
  try {
    const user = await getUserById(req.user.id, 'businessUnit businessUnitStatus businessUnitRequestedAt businessUnitApprovedAt');
    
    res.json({
      success: true,
      data: {
        businessUnit: user?.businessUnit || null,
        status: user?.businessUnitStatus || null,
        requestedAt: user?.businessUnitRequestedAt || null,
        approvedAt: user?.businessUnitApprovedAt || null,
        needsSelection: !user?.businessUnit
      }
    });

  } catch (error) {
    logger.error('[BusinessUnit] Error getting business unit status:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Failed to get business unit status' 
    });
  }
});

module.exports = router;