const express = require('express');
const { requireJwtAuth } = require('../../server/middleware');
const { checkAdminOrHigher } = require('../../server/middleware/roles/university');
const { Department, University } = require('../../models/university');
const { User } = require('../../db/models');

const router = express.Router();

router.use(requireJwtAuth);
router.use(checkAdminOrHigher);

// GET /api/university/departments - List all departments
router.get('/', async (req, res) => {
  try {
    const { page = 1, limit = 50, universityId } = req.query;

    const query = {};
    if (universityId) query.universityId = universityId;

    const departments = await Department.find(query)
      .populate('head', 'name email')
      .populate('members', 'name email role')
      .populate('universityId', 'name domain')
      .limit(limit * 1)
      .skip((page - 1) * limit)
      .sort({ name: 1 });

    const total = await Department.countDocuments(query);

    res.json({
      success: true,
      data: {
        departments,
        pagination: {
          currentPage: parseInt(page),
          totalPages: Math.ceil(total / limit),
          totalDepartments: total,
          departmentsPerPage: parseInt(limit)
        }
      }
    });
  } catch (error) {
    console.error('Departments list error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch departments'
    });
  }
});

// POST /api/university/departments - Create new department
router.post('/', async (req, res) => {
  try {
    const { name, code, universityId, headId, budgetAllocation, quotaLimits, settings } = req.body;

    // Validate university exists
    const university = await University.findById(universityId);
    if (!university) {
      return res.status(400).json({
        success: false,
        error: 'University not found'
      });
    }

    // Check if department code already exists
    const existingDept = await Department.findOne({
      $or: [
        { code, universityId },
        { name, universityId }
      ]
    });

    if (existingDept) {
      return res.status(400).json({
        success: false,
        error: 'Department with this name or code already exists'
      });
    }

    const department = new Department({
      universityId,
      name,
      code,
      head: headId,
      budgetAllocation: budgetAllocation || 0,
      quotaLimits: quotaLimits || {},
      settings: settings || {}
    });

    await department.save();

    // Update university admin users if head is provided
    if (headId) {
      const user = await User.findById(headId);
      if (user) {
        user.department = name;
        await user.save();
      }
    }

    res.status(201).json({
      success: true,
      data: department
    });
  } catch (error) {
    console.error('Create department error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to create department'
    });
  }
});

// PUT /api/university/departments/:id - Update department
router.put('/:id', async (req, res) => {
  try {
    const { name, code, headId, budgetAllocation, quotaLimits, settings, status } = req.body;

    const department = await Department.findById(req.params.id);
    if (!department) {
      return res.status(404).json({
        success: false,
        error: 'Department not found'
      });
    }

    const updateData = {};
    if (name !== undefined) updateData.name = name;
    if (code !== undefined) updateData.code = code;
    if (headId !== undefined) updateData.head = headId;
    if (budgetAllocation !== undefined) updateData.budgetAllocation = budgetAllocation;
    if (quotaLimits !== undefined) updateData.quotaLimits = quotaLimits;
    if (settings !== undefined) updateData.settings = settings;
    if (status !== undefined) updateData.status = status;

    const updatedDepartment = await Department.findByIdAndUpdate(
      req.params.id,
      updateData,
      { new: true }
    ).populate('head', 'name email');

    res.json({
      success: true,
      data: updatedDepartment
    });
  } catch (error) {
    console.error('Update department error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to update department'
    });
  }
});

// DELETE /api/university/departments/:id - Delete department
router.delete('/:id', async (req, res) => {
  try {
    const department = await Department.findById(req.params.id);
    if (!department) {
      return res.status(404).json({
        success: false,
        error: 'Department not found'
      });
    }

    await Department.findByIdAndDelete(req.params.id);

    res.json({
      success: true,
      message: 'Department deleted successfully'
    });
  } catch (error) {
    console.error('Delete department error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to delete department'
    });
  }
});

// GET /api/university/departments/:id/metrics - Get department metrics
router.get('/:id/metrics', async (req, res) => {
  try {
    const department = await Department.findById(req.params.id);
    if (!department) {
      return res.status(404).json({
        success: false,
        error: 'Department not found'
      });
    }

    // Calculate real metrics from usage data
    const { UniversityUsage } = require('../../models/university');
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const metrics = await UniversityUsage.aggregate([
      {
        $match: {
          department: department.name,
          requestTime: { $gte: thirtyDaysAgo }
        }
      },
      {
        $group: {
          _id: null,
          totalUsers: { $addToSet: '$userId' },
          totalCost: { $sum: '$cost.total' },
          totalTokens: { $sum: '$tokensUsed.total' },
          totalRequests: { $sum: 1 },
          avgLatency: { $avg: '$latency' }
        }
      }
    ]);

    const summary = metrics[0] || {};

    res.json({
      success: true,
      data: {
        ...department.toObject(),
        metrics: {
          totalUsers: summary.totalUsers ? summary.totalUsers.length : 0,
          totalSpent: summary.totalCost || 0,
          totalTokens: summary.totalTokens || 0,
          avgLatency: summary.avgLatency || 0,
          totalRequests: summary.totalRequests || 0
        }
      }
    });
  } catch (error) {
    console.error('Department metrics error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch department metrics'
    });
  }
});

module.exports = router;