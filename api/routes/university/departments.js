const express = require('express');
const { requireJwtAuth } = require('../../server/middleware');
const { checkAdminOrHigher } = require('../../server/middleware/roles/university');
const { SystemRoles } = require('librechat-data-provider');
const Department = require('../../models/university/Department');
const { User } = require('../../db/models');
const { UniversityUsage, UniversityBudget } = require('../../models/university');
const { departmentBudgetIntegration } = require('../../services/departmentBudgetIntegration');
const { emitDepartmentUpdate, emitDepartmentAlert, emitUserAssignmentUpdate } = require('../../server/websockets/departmentMonitor');
const { logger } = require('@librechat/data-schemas');

const router = express.Router();

// Helper function to check if user has admin or higher role
const checkAdminRole = (user) => {
  const adminRoles = [SystemRoles.SUPER_ADMIN, SystemRoles.ADMIN];
  return user && adminRoles.includes(user.role);
};

// Helper function to check if user has specific role
const hasRole = (user, roles) => {
  return user && roles.includes(user.role);
};

// GET /api/university/departments/check-availability - Check if department name or code is available
router.get('/check-availability', requireJwtAuth, async (req, res) => {
  if (!checkAdminRole(req.user)) {
    return res.status(403).json({
      success: false,
      message: 'Insufficient permissions',
      requiredRole: 'ADMIN or SUPER_ADMIN',
      userRole: req.user.role
    });
  }
  
  try {
    const { name, code, excludeId } = req.query;
    
    if (!name && !code) {
      return res.status(400).json({
        success: false,
        message: 'Either name or code parameter is required'
      });
    }
    
    const query = { $or: [] };
    
    if (name) {
      // Use case-insensitive regex for name comparison
      const normalizedName = name.trim();
      query.$or.push({ name: { $regex: new RegExp(`^${normalizedName}$`, 'i') } });
    }
    
    if (code) {
      // Use uppercase for code comparison
      const normalizedCode = code.trim().toUpperCase();
      query.$or.push({ code: normalizedCode });
    }
    
    // Exclude current department when editing
    if (excludeId) {
      query._id = { $ne: excludeId };
    }
    
    const existingDept = await Department.findOne(query);
    
    // Check conflicts using the same logic as the query
    let nameConflict = false;
    let codeConflict = false;
    
    if (existingDept && name) {
      // Use case-insensitive comparison for names (same as query)
      nameConflict = existingDept.name.toLowerCase() === name.trim().toLowerCase();
    }
    
    if (existingDept && code) {
      // Use exact uppercase comparison for codes (same as query)
      codeConflict = existingDept.code === code.trim().toUpperCase();
    }
    
    res.json({
      success: true,
      available: !existingDept,
      conflicts: existingDept ? {
        name: nameConflict,
        code: codeConflict
      } : null,
      existingDepartment: existingDept ? {
        id: existingDept._id,
        name: existingDept.name,
        code: existingDept.code
      } : null
    });
  } catch (error) {
    logger.error('Error checking department availability:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to check department availability',
      error: error.message
    });
  }
});

// GET /api/university/departments - Get all departments with stats
router.get('/', requireJwtAuth, async (req, res) => {
  if (!checkAdminRole(req.user)) {
    return res.status(403).json({
      success: false,
      message: 'Insufficient permissions',
      requiredRole: 'ADMIN or SUPER_ADMIN',
      userRole: req.user.role
    });
  }
  try {
    const { page = 1, limit = 20, status = 'active', search } = req.query;
    const skip = (page - 1) * limit;

    let query = { status };
    
    if (search) {
      query.$or = [
        { name: { $regex: search, $options: 'i' } },
        { code: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } }
      ];
    }

    const [departments, total] = await Promise.all([
      Department.find(query)
        .populate('head.userId', 'name email')
        .populate('createdBy', 'name email')
        .populate('lastModifiedBy', 'name email')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(parseInt(limit)),
      Department.countDocuments(query)
    ]);

    // Update stats for each department
    const updatedDepartments = await Promise.all(
      departments.map(async (dept) => {
        try {
          await dept.updateStats();
          return dept;
        } catch (error) {
          logger.error(`Failed to update stats for department ${dept.name}:`, error);
          return dept;
        }
      })
    );

    res.json({
      success: true,
      departments: updatedDepartments,
      pagination: {
        currentPage: parseInt(page),
        totalPages: Math.ceil(total / limit),
        total,
        hasNext: skip + departments.length < total,
        hasPrev: page > 1
      }
    });
  } catch (error) {
    logger.error('Error fetching departments:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch departments',
      error: error.message
    });
  }
});

// GET /api/university/departments/:departmentId - Get specific department
router.get('/:departmentId', requireJwtAuth, async (req, res) => {
  if (!checkAdminRole(req.user)) {
    return res.status(403).json({
      success: false,
      message: 'Insufficient permissions',
      requiredRole: 'ADMIN or SUPER_ADMIN',
      userRole: req.user.role
    });
  }
  try {
    const { departmentId } = req.params;
    
    const department = await Department.findById(departmentId)
      .populate('head.userId', 'name email avatar role')
      .populate('createdBy', 'name email')
      .populate('lastModifiedBy', 'name email');

    if (!department) {
      return res.status(404).json({
        success: false,
        message: 'Department not found'
      });
    }

    // Update and get fresh stats
    await department.updateStats();

    // Get department users
    const users = await User.find({ department: department.name })
      .select('name email role department lastLoginIP createdAt')
      .sort({ createdAt: -1 });

    // Get recent activity
    const recentUsage = await UniversityUsage.find({ department: department.name })
      .populate('userId', 'name email')
      .sort({ requestTime: -1 })
      .limit(10);

    // Get budget information
    const budget = await UniversityBudget.findOne({ department: department.name });

    res.json({
      success: true,
      department,
      users,
      recentUsage,
      budget
    });
  } catch (error) {
    logger.error('Error fetching department details:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch department details',
      error: error.message
    });
  }
});

// POST /api/university/departments - Create new department
router.post('/', requireJwtAuth, async (req, res) => {
  if (!checkAdminRole(req.user)) {
    return res.status(403).json({
      success: false,
      message: 'Insufficient permissions',
      requiredRole: 'ADMIN or SUPER_ADMIN',
      userRole: req.user.role
    });
  }
  try {
    logger.info('Department creation request received:', {
      user: req.user?.email,
      role: req.user?.role,
      body: JSON.stringify(req.body, null, 2)
    });

    const {
      name,
      code,
      description,
      head,
      settings,
      status = 'active'
    } = req.body;

    // Validate required fields
    if (!name || !code) {
      logger.warn('Department creation failed: missing required fields', { name, code });
      return res.status(400).json({
        success: false,
        message: 'Department name and code are required'
      });
    }

    // Check if department with same name or code exists
    logger.info('Checking for existing department:', { name, code: code.toUpperCase() });
    const existingDept = await Department.findOne({
      $or: [{ name }, { code: code.toUpperCase() }]
    });

    if (existingDept) {
      logger.warn('Department creation failed: duplicate found', {
        existingName: existingDept.name,
        existingCode: existingDept.code,
        requestedName: name,
        requestedCode: code
      });
      return res.status(409).json({
        success: false,
        message: `Department with ${existingDept.name === name ? 'name' : 'code'} already exists`
      });
    }

    // Validate head if provided
    if (head?.userId) {
      const headUser = await User.findById(head.userId);
      if (!headUser) {
        return res.status(400).json({
          success: false,
          message: 'Department head user not found'
        });
      }
      head.name = headUser.name;
      head.email = headUser.email;
    }

    const department = new Department({
      name: name.trim(), // Store original case but normalize comparison
      code: code.toUpperCase().trim(),
      description: description?.trim(),
      head,
      settings: {
        defaultBudget: settings?.defaultBudget || 1000,
        defaultDailyAPILimit: settings?.defaultDailyAPILimit || 100,
        defaultMonthlyAPILimit: settings?.defaultMonthlyAPILimit || 3100, // Slightly higher than 30x daily
        allowedModels: settings?.allowedModels || ['gpt-4o-mini', 'claude-haiku'],
        autoEnrollment: settings?.autoEnrollment || { enabled: false }
      },
      status,
      createdBy: req.user.id
    });

    await department.save();

    // Create integrated budget records using the integration service
    await departmentBudgetIntegration.createBudgetForDepartment(department, req.user.id);

    await department.populate('createdBy', 'name email');

    logger.info(`Department '${department.name}' created by user ${req.user.email}`);

    // Emit real-time department update
    try {
      emitDepartmentUpdate('department:global', {
        department: department.name,
        status: department.status,
        action: 'created',
        departmentId: department._id,
        userCount: 0,
        createdBy: req.user.email,
        timestamp: new Date().toISOString()
      });
      
      emitDepartmentUpdate(`department:${department.name}`, {
        department: department.name,
        status: department.status,
        action: 'created',
        departmentId: department._id,
        userCount: 0,
        createdBy: req.user.email,
        timestamp: new Date().toISOString()
      });
    } catch (wsError) {
      logger.warn('Failed to emit real-time department update:', wsError);
    }

    res.status(201).json({
      success: true,
      message: 'Department created successfully',
      department
    });
  } catch (error) {
    logger.error('Error creating department:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to create department',
      error: error.message
    });
  }
});

// PUT /api/university/departments/:departmentId - Update department
router.put('/:departmentId', requireJwtAuth, async (req, res) => {
  if (!checkAdminRole(req.user)) {
    return res.status(403).json({
      success: false,
      message: 'Insufficient permissions',
      requiredRole: 'ADMIN or SUPER_ADMIN',
      userRole: req.user.role
    });
  }
  try {
    const { departmentId } = req.params;
    const {
      name,
      code,
      description,
      head,
      settings,
      status
    } = req.body;

    const department = await Department.findById(departmentId);
    if (!department) {
      return res.status(404).json({
        success: false,
        message: 'Department not found'
      });
    }

    // Check for conflicts if name or code is being changed
    if (name && name !== department.name) {
      const nameConflict = await Department.findOne({ name, _id: { $ne: departmentId } });
      if (nameConflict) {
        return res.status(409).json({
          success: false,
          message: 'Department name already exists'
        });
      }
    }

    if (code && code.toUpperCase() !== department.code) {
      const codeConflict = await Department.findOne({ 
        code: code.toUpperCase(), 
        _id: { $ne: departmentId } 
      });
      if (codeConflict) {
        return res.status(409).json({
          success: false,
          message: 'Department code already exists'
        });
      }
    }

    // Validate head if provided
    if (head?.userId) {
      const headUser = await User.findById(head.userId);
      if (!headUser) {
        return res.status(400).json({
          success: false,
          message: 'Department head user not found'
        });
      }
      head.name = headUser.name;
      head.email = headUser.email;
    }

    // Store old name for potential user updates
    const oldName = department.name;

    // Update department
    if (name) department.name = name.trim();
    if (code) department.code = code.toUpperCase().trim();
    if (description !== undefined) department.description = description?.trim();
    if (head !== undefined) department.head = head;
    if (settings) {
      department.settings = {
        ...department.settings,
        ...settings
      };
    }
    if (status) department.status = status;
    department.lastModifiedBy = req.user.id;

    await department.save();

    // Handle department name changes and budget updates
    if (name && name !== oldName) {
      await User.updateMany(
        { department: oldName },
        { department: name }
      );

      // Update usage records
      await UniversityUsage.updateMany(
        { department: oldName },
        { department: name }
      );

      // Update budget records using integration service
      await departmentBudgetIntegration.handleDepartmentNameChange(oldName, name, req.user.id);

      logger.info(`Updated department references from '${oldName}' to '${name}'`);
    }

    // Update budget settings if department settings changed
    if (settings) {
      await departmentBudgetIntegration.updateBudgetFromDepartment(department, req.user.id);
      logger.info(`Updated budget settings for department '${department.name}'`);
    }

    await department.populate(['createdBy', 'lastModifiedBy'], 'name email');

    logger.info(`Department '${department.name}' updated by user ${req.user.email}`);

    // Emit real-time department update
    try {
      emitDepartmentUpdate('department:global', {
        department: department.name,
        status: department.status,
        action: 'updated',
        departmentId: department._id,
        userCount: department.users ? department.users.length : 0,
        updatedBy: req.user.email,
        changes: {
          name: name !== department.name,
          status: status !== department.status,
          settings: !!settings
        },
        timestamp: new Date().toISOString()
      });
      
      emitDepartmentUpdate(`department:${department.name}`, {
        department: department.name,
        status: department.status,
        action: 'updated',
        departmentId: department._id,
        userCount: department.users ? department.users.length : 0,
        updatedBy: req.user.email,
        changes: {
          name: name !== department.name,
          status: status !== department.status,
          settings: !!settings
        },
        timestamp: new Date().toISOString()
      });
      
      // If department name changed, emit to old room as well
      const oldName = department.name;
      if (name && name !== oldName) {
        emitDepartmentUpdate(`department:${oldName}`, {
          department: name,
          status: department.status,
          action: 'renamed',
          departmentId: department._id,
          oldName: oldName,
          newName: name,
          updatedBy: req.user.email,
          timestamp: new Date().toISOString()
        });
      }
    } catch (wsError) {
      logger.warn('Failed to emit real-time department update:', wsError);
    }

    res.json({
      success: true,
      message: 'Department updated successfully',
      department
    });
  } catch (error) {
    logger.error('Error updating department:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update department',
      error: error.message
    });
  }
});

// DELETE /api/university/departments/:departmentId - Delete department
router.delete('/:departmentId', requireJwtAuth, async (req, res) => {
  if (!hasRole(req.user, [SystemRoles.SUPER_ADMIN, SystemRoles.UNIVERSITY_ADMIN])) {
    return res.status(403).json({
      success: false,
      message: 'Insufficient permissions',
      requiredRole: 'SUPER_ADMIN or UNIVERSITY_ADMIN',
      userRole: req.user.role
    });
  }
  try {
    const { departmentId } = req.params;
    const { transferTo } = req.body; // Optional: transfer users to another department

    const department = await Department.findById(departmentId);
    if (!department) {
      return res.status(404).json({
        success: false,
        message: 'Department not found'
      });
    }

    // Check if there are users in this department
    const userCount = await User.countDocuments({ department: department.name });
    
    if (userCount > 0) {
      if (transferTo) {
        // Validate target department
        const targetDept = await Department.findById(transferTo);
        if (!targetDept) {
          return res.status(400).json({
            success: false,
            message: 'Target department for transfer not found'
          });
        }

        // Transfer users
        await User.updateMany(
          { department: department.name },
          { department: targetDept.name }
        );

        // Transfer usage records
        await UniversityUsage.updateMany(
          { department: department.name },
          { department: targetDept.name }
        );

        logger.info(`Transferred ${userCount} users from '${department.name}' to '${targetDept.name}'`);
      } else {
        return res.status(400).json({
          success: false,
          message: `Cannot delete department with ${userCount} users. Please specify a department to transfer users to.`,
          userCount
        });
      }
    }

    // Archive related budgets using integration service
    await departmentBudgetIntegration.archiveBudgetsForDepartment(department.name, req.user.id);

    // Delete the department
    await Department.findByIdAndDelete(departmentId);

    logger.info(`Department '${department.name}' deleted by user ${req.user.email}`);

    // Emit real-time department deletion
    try {
      emitDepartmentUpdate('department:global', {
        department: department.name,
        status: 'deleted',
        action: 'deleted',
        departmentId: department._id,
        userCount,
        deletedBy: req.user.email,
        transferredTo: transferTo ? await Department.findById(transferTo).select('name') : null,
        timestamp: new Date().toISOString()
      });
      
      emitDepartmentUpdate(`department:${department.name}`, {
        department: department.name,
        status: 'deleted',
        action: 'deleted',
        departmentId: department._id,
        userCount,
        deletedBy: req.user.email,
        transferredTo: transferTo ? await Department.findById(transferTo).select('name') : null,
        timestamp: new Date().toISOString()
      });

      // If users were transferred, emit update to target department
      if (transferTo && userCount > 0) {
        const targetDept = await Department.findById(transferTo);
        if (targetDept) {
          const targetUserCount = await User.countDocuments({ department: targetDept.name });
          emitDepartmentUpdate(`department:${targetDept.name}`, {
            department: targetDept.name,
            status: targetDept.status,
            action: 'users_transferred',
            departmentId: targetDept._id,
            userCount: targetUserCount,
            transferredUsers: userCount,
            fromDepartment: department.name,
            updatedBy: req.user.email,
            timestamp: new Date().toISOString()
          });
        }
      }
    } catch (wsError) {
      logger.warn('Failed to emit real-time department deletion:', wsError);
    }

    res.json({
      success: true,
      message: 'Department deleted successfully',
      usersTransferred: userCount,
      transferredTo: transferTo ? await Department.findById(transferTo).select('name') : null
    });
  } catch (error) {
    logger.error('Error deleting department:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to delete department',
      error: error.message
    });
  }
});

// POST /api/university/departments/:departmentId/assign-users - Assign users to department
router.post('/:departmentId/assign-users', requireJwtAuth, async (req, res) => {
  if (!checkAdminRole(req.user)) {
    return res.status(403).json({
      success: false,
      message: 'Insufficient permissions',
      requiredRole: 'ADMIN or SUPER_ADMIN',
      userRole: req.user.role
    });
  }
  try {
    const { departmentId } = req.params;
    const { userIds } = req.body;

    if (!userIds || !Array.isArray(userIds) || userIds.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'User IDs array is required'
      });
    }

    const department = await Department.findById(departmentId);
    if (!department) {
      return res.status(404).json({
        success: false,
        message: 'Department not found'
      });
    }

    // Validate users exist
    const users = await User.find({ _id: { $in: userIds } }).select('name email department');
    if (users.length !== userIds.length) {
      return res.status(400).json({
        success: false,
        message: 'Some users not found'
      });
    }

    // Update users' department
    const result = await User.updateMany(
      { _id: { $in: userIds } },
      { department: department.name }
    );

    // Update department stats
    await department.updateStats();

    // Get updated user count for the department
    const updatedUserCount = await User.countDocuments({ department: department.name });

    logger.info(`Assigned ${result.modifiedCount} users to department '${department.name}'`);

    // Emit real-time user assignment updates
    try {
      // Emit to the specific department room
      emitUserAssignmentUpdate(`department:${department.name}`, {
        department: department.name,
        action: 'users_assigned',
        departmentId: department._id,
        userCount: updatedUserCount,
        assignedUsers: result.modifiedCount,
        assignedBy: req.user.email,
        users: users.map(u => ({
          id: u._id,
          name: u.name,
          email: u.email,
          previousDepartment: u.department
        })),
        timestamp: new Date().toISOString()
      });

      // Emit to global department room for admin visibility
      emitUserAssignmentUpdate('department:global', {
        department: department.name,
        action: 'users_assigned',
        departmentId: department._id,
        userCount: updatedUserCount,
        assignedUsers: result.modifiedCount,
        assignedBy: req.user.email,
        timestamp: new Date().toISOString()
      });

      // If users were transferred from other departments, emit updates to those departments too
      const previousDepartments = [...new Set(users.map(u => u.department).filter(dept => dept && dept !== department.name))];
      for (const prevDept of previousDepartments) {
        const prevDeptUserCount = await User.countDocuments({ department: prevDept });
        emitUserAssignmentUpdate(`department:${prevDept}`, {
          department: prevDept,
          action: 'users_removed',
          userCount: prevDeptUserCount,
          removedUsers: users.filter(u => u.department === prevDept).length,
          transferredTo: department.name,
          updatedBy: req.user.email,
          timestamp: new Date().toISOString()
        });
      }
    } catch (wsError) {
      logger.warn('Failed to emit real-time user assignment update:', wsError);
    }

    res.json({
      success: true,
      message: `Successfully assigned ${result.modifiedCount} users to ${department.name}`,
      assignedCount: result.modifiedCount,
      users: users.map(u => ({ id: u._id, name: u.name, email: u.email, previousDepartment: u.department }))
    });
  } catch (error) {
    logger.error('Error assigning users to department:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to assign users to department',
      error: error.message
    });
  }
});

// GET /api/university/departments/unassigned-users - Get users without department
router.get('/system/unassigned-users', requireJwtAuth, async (req, res) => {
  if (!checkAdminRole(req.user)) {
    return res.status(403).json({
      success: false,
      message: 'Insufficient permissions',
      requiredRole: 'ADMIN or SUPER_ADMIN',
      userRole: req.user.role
    });
  }
  try {
    const { page = 1, limit = 50 } = req.query;
    const skip = (page - 1) * limit;

    const [users, total] = await Promise.all([
      User.find({
        $or: [
          { department: { $exists: false } },
          { department: null },
          { department: '' }
        ]
      })
      .select('name email role createdAt lastLoginIP')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit)),
      User.countDocuments({
        $or: [
          { department: { $exists: false } },
          { department: null },
          { department: '' }
        ]
      })
    ]);

    // Try to suggest departments based on email
    const usersWithSuggestions = await Promise.all(
      users.map(async (user) => {
        const suggestedDept = await Department.findByEmail(user.email);
        return {
          ...user.toObject(),
          suggestedDepartment: suggestedDept ? { id: suggestedDept._id, name: suggestedDept.name } : null
        };
      })
    );

    res.json({
      success: true,
      users: usersWithSuggestions,
      pagination: {
        currentPage: parseInt(page),
        totalPages: Math.ceil(total / limit),
        total,
        hasNext: skip + users.length < total,
        hasPrev: page > 1
      }
    });
  } catch (error) {
    logger.error('Error fetching unassigned users:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch unassigned users',
      error: error.message
    });
  }
});

// POST /api/university/departments/auto-assign - Auto-assign users based on email patterns
router.post('/system/auto-assign', requireJwtAuth, async (req, res) => {
  if (!checkAdminRole(req.user)) {
    return res.status(403).json({
      success: false,
      message: 'Insufficient permissions',
      requiredRole: 'ADMIN or SUPER_ADMIN',
      userRole: req.user.role
    });
  }
  try {
    const { dryRun = false } = req.body;
    
    const unassignedUsers = await User.find({
      $or: [
        { department: { $exists: false } },
        { department: null },
        { department: '' }
      ]
    }).select('name email');

    const assignments = [];
    
    for (const user of unassignedUsers) {
      const department = await Department.findByEmail(user.email);
      if (department) {
        assignments.push({
          userId: user._id,
          userName: user.name,
          userEmail: user.email,
          departmentId: department._id,
          departmentName: department.name
        });
        
        if (!dryRun) {
          user.department = department.name;
          await user.save();
        }
      }
    }

    if (!dryRun && assignments.length > 0) {
      // Update department stats for affected departments
      const affectedDepts = [...new Set(assignments.map(a => a.departmentName))];
      await Promise.all(
        affectedDepts.map(async (deptName) => {
          const dept = await Department.findOne({ name: deptName });
          if (dept) await dept.updateStats();
        })
      );

      logger.info(`Auto-assigned ${assignments.length} users to departments`);

      // Emit real-time auto-assignment updates
      try {
        // Group assignments by department
        const assignmentsByDept = {};
        assignments.forEach(assignment => {
          if (!assignmentsByDept[assignment.departmentName]) {
            assignmentsByDept[assignment.departmentName] = [];
          }
          assignmentsByDept[assignment.departmentName].push(assignment);
        });

        // Emit updates for each affected department
        for (const [deptName, deptAssignments] of Object.entries(assignmentsByDept)) {
          const dept = await Department.findOne({ name: deptName });
          const userCount = await User.countDocuments({ department: deptName });
          
          emitUserAssignmentUpdate(`department:${deptName}`, {
            department: deptName,
            action: 'auto_assigned',
            departmentId: dept ? dept._id : null,
            userCount,
            assignedUsers: deptAssignments.length,
            assignedBy: 'system',
            autoAssigned: true,
            users: deptAssignments.map(a => ({
              id: a.userId,
              name: a.userName,
              email: a.userEmail
            })),
            timestamp: new Date().toISOString()
          });

          // Also emit to global room for admin visibility
          emitUserAssignmentUpdate('department:global', {
            department: deptName,
            action: 'auto_assigned',
            departmentId: dept ? dept._id : null,
            userCount,
            assignedUsers: deptAssignments.length,
            assignedBy: 'system',
            autoAssigned: true,
            timestamp: new Date().toISOString()
          });
        }

        // Emit summary to global room
        emitDepartmentUpdate('department:global', {
          action: 'auto_assignment_completed',
          totalAssigned: assignments.length,
          departmentsAffected: Object.keys(assignmentsByDept).length,
          triggeredBy: req.user.email,
          timestamp: new Date().toISOString()
        });
      } catch (wsError) {
        logger.warn('Failed to emit real-time auto-assignment updates:', wsError);
      }
    }

    res.json({
      success: true,
      message: dryRun ? 'Preview of auto-assignment' : `Successfully auto-assigned ${assignments.length} users`,
      assignments,
      dryRun
    });
  } catch (error) {
    logger.error('Error in auto-assignment:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to auto-assign users',
      error: error.message
    });
  }
});

module.exports = router;