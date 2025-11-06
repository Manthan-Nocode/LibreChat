const express = require('express');
const router = express.Router();
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const requireJwtAuth = require('~/server/middleware/requireJwtAuth');
const requireSuperAdmin = require('~/middleware/requireSuperAdmin');
const Company = require('~/models/company/Company');
const { User } = require('~/models');
const { logger } = require('@librechat/data-schemas');

/**
 * Generate random secure password
 */
function generatePassword(length = 16) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*';
  let password = '';
  for (let i = 0; i < length; i++) {
    password += chars.charAt(crypto.randomInt(0, chars.length));
  }
  return password;
}

/**
 * Create support account for company
 */
async function createSupportAccount(companyId, supportEmail) {
  try {
    // Generate secure random password
    const plainPassword = generatePassword(20);
    const hashedPassword = await bcrypt.hash(plainPassword, 10);

    const supportUser = await User.create({
      name: 'Support Admin',
      email: supportEmail,
      emailVerified: true,
      password: hashedPassword,
      provider: 'local',
      role: 'admin',
      companyId: companyId,
      isSuperAdmin: true,
      isSupportAccount: true,
      excludeFromBilling: true,
      username: supportEmail.split('@')[0],
    });

    logger.info(`[createSupportAccount] Support account created: ${supportEmail}`);
    
    return {
      userId: supportUser._id,
      email: supportEmail,
      password: plainPassword, // Return plain password for initial setup
    };
  } catch (error) {
    logger.error('[createSupportAccount] Error creating support account:', error);
    throw error;
  }
}

/**
 * POST /api/admin/companies
 * Create new company with support account
 */
router.post('/', requireJwtAuth, requireSuperAdmin, async (req, res) => {
  try {
    const {
      name,
      domain,
      supportEmail,
      branding = {},
      settings = {},
      businessUnits = [],
      status = 'trial'
    } = req.body;

    // Validation
    if (!name || !domain) {
      return res.status(400).json({ 
        error: 'Validation failed',
        message: 'Company name and domain are required'
      });
    }

    // Check if domain already exists
    const existingCompany = await Company.findOne({ domain });
    if (existingCompany) {
      return res.status(409).json({ 
        error: 'Conflict',
        message: `Company with domain ${domain} already exists`
      });
    }

    // Default support email if not provided
    const finalSupportEmail = supportEmail || process.env.SUPPORT_EMAIL || 'support@extensionlabs.ai';

    // Create company
    const company = await Company.create({
      name,
      domain,
      adminUsers: [],
      settings: {
        budgetLimit: settings.budgetLimit || 100000,
        quotaLimit: settings.quotaLimit || 1000000,
        enabledModels: settings.enabledModels || ['gpt-4', 'gpt-3.5-turbo'],
        complianceLevel: settings.complianceLevel || 'standard',
        autoAssignUsers: settings.autoAssignUsers !== false,
      },
      branding: {
        appTitle: branding.appTitle || name,
        companyName: branding.companyName || name,
        logo: branding.logo,
        favicon: branding.favicon,
        primaryColor: branding.primaryColor || '#10a37f',
        secondaryColor: branding.secondaryColor,
        headerText: branding.headerText,
        footerText: branding.footerText,
      },
      businessUnits: businessUnits,
      status: status,
    });

    logger.info(`[POST /companies] Company created: ${name} (${company._id})`);

    // Create support account
    const supportAccount = await createSupportAccount(company._id, finalSupportEmail);

    // Add support user to company's adminUsers
    await Company.findByIdAndUpdate(
      company._id,
      { $push: { adminUsers: supportAccount.userId } }
    );

    res.status(201).json({
      message: 'Company created successfully',
      company: {
        id: company._id,
        name: company.name,
        domain: company.domain,
        status: company.status,
        branding: company.branding,
        settings: company.settings,
        businessUnits: company.businessUnits,
        createdAt: company.createdAt,
      },
      supportAccount: {
        email: supportAccount.email,
        password: supportAccount.password, // IMPORTANT: Save this password securely!
        userId: supportAccount.userId,
        note: 'Save this password securely. It will not be shown again.',
      },
    });
  } catch (error) {
    logger.error('[POST /companies] Error creating company:', error);
    res.status(500).json({ 
      error: 'Internal server error',
      message: 'Failed to create company',
      details: error.message 
    });
  }
});

/**
 * GET /api/admin/companies
 * List all companies (with pagination and search)
 */
router.get('/', requireJwtAuth, requireSuperAdmin, async (req, res) => {
  try {
    const {
      page = 1,
      limit = 20,
      search = '',
      status = '',
      sortBy = 'createdAt',
      sortOrder = 'desc'
    } = req.query;

    const query = {};
    
    // Search filter
    if (search) {
      query.$or = [
        { name: { $regex: search, $options: 'i' } },
        { domain: { $regex: search, $options: 'i' } }
      ];
    }

    // Status filter
    if (status) {
      query.status = status;
    }

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const sort = { [sortBy]: sortOrder === 'asc' ? 1 : -1 };

    const [companies, total] = await Promise.all([
      Company.find(query)
        .select('name domain status branding.companyName settings.budgetLimit createdAt updatedAt')
        .sort(sort)
        .skip(skip)
        .limit(parseInt(limit))
        .lean(),
      Company.countDocuments(query)
    ]);

    // Get user count for each company
    const companiesWithStats = await Promise.all(
      companies.map(async (company) => {
        const userCount = await User.countDocuments({ 
          companyId: company._id,
          isSupportAccount: { $ne: true } // Exclude support accounts
        });
        return {
          ...company,
          userCount
        };
      })
    );

    res.json({
      companies: companiesWithStats,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        totalPages: Math.ceil(total / parseInt(limit)),
      },
    });
  } catch (error) {
    logger.error('[GET /companies] Error listing companies:', error);
    res.status(500).json({ 
      error: 'Internal server error',
      message: 'Failed to list companies' 
    });
  }
});

/**
 * GET /api/admin/companies/:id
 * Get single company details
 */
router.get('/:id', requireJwtAuth, requireSuperAdmin, async (req, res) => {
  try {
    const { id } = req.params;

    const company = await Company.findById(id)
      .populate('adminUsers', 'name email role')
      .lean();

    if (!company) {
      return res.status(404).json({ 
        error: 'Not found',
        message: 'Company not found' 
      });
    }

    // Get statistics
    const [
      totalUsers,
      activeUsers,
      supportAccounts
    ] = await Promise.all([
      User.countDocuments({ companyId: company._id }),
      User.countDocuments({ 
        companyId: company._id,
        lastLoginAt: { $gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) } // Last 30 days
      }),
      User.find({ 
        companyId: company._id,
        isSupportAccount: true 
      }).select('email name').lean()
    ]);

    res.json({
      company: {
        ...company,
        stats: {
          totalUsers,
          activeUsers,
          supportAccounts: supportAccounts.length,
        },
        supportAccounts
      }
    });
  } catch (error) {
    logger.error('[GET /companies/:id] Error fetching company:', error);
    res.status(500).json({ 
      error: 'Internal server error',
      message: 'Failed to fetch company details' 
    });
  }
});

/**
 * PUT /api/admin/companies/:id
 * Update company details
 */
router.put('/:id', requireJwtAuth, requireSuperAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const {
      name,
      domain,
      branding,
      settings,
      businessUnits,
      status
    } = req.body;

    const company = await Company.findById(id);
    if (!company) {
      return res.status(404).json({ 
        error: 'Not found',
        message: 'Company not found' 
      });
    }

    // Check if domain is being changed and if it conflicts
    if (domain && domain !== company.domain) {
      const existingCompany = await Company.findOne({ domain, _id: { $ne: id } });
      if (existingCompany) {
        return res.status(409).json({ 
          error: 'Conflict',
          message: `Domain ${domain} is already in use by another company`
        });
      }
    }

    // Update fields
    if (name) company.name = name;
    if (domain) company.domain = domain;
    if (status) company.status = status;
    if (businessUnits) company.businessUnits = businessUnits;

    // Update branding (merge with existing)
    if (branding) {
      company.branding = {
        ...company.branding,
        ...branding
      };
    }

    // Update settings (merge with existing)
    if (settings) {
      company.settings = {
        ...company.settings,
        ...settings
      };
    }

    company.updatedAt = new Date();
    await company.save();

    logger.info(`[PUT /companies/:id] Company updated: ${company.name} (${id})`);

    res.json({
      message: 'Company updated successfully',
      company: {
        id: company._id,
        name: company.name,
        domain: company.domain,
        status: company.status,
        branding: company.branding,
        settings: company.settings,
        businessUnits: company.businessUnits,
        updatedAt: company.updatedAt,
      }
    });
  } catch (error) {
    logger.error('[PUT /companies/:id] Error updating company:', error);
    res.status(500).json({ 
      error: 'Internal server error',
      message: 'Failed to update company',
      details: error.message 
    });
  }
});

/**
 * DELETE /api/admin/companies/:id
 * Soft delete company (set status to 'suspended')
 */
router.delete('/:id', requireJwtAuth, requireSuperAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const { hardDelete = false } = req.query;

    const company = await Company.findById(id);
    if (!company) {
      return res.status(404).json({ 
        error: 'Not found',
        message: 'Company not found' 
      });
    }

    if (hardDelete === 'true') {
      // Hard delete (use with caution!)
      await Company.findByIdAndDelete(id);
      logger.warn(`[DELETE /companies/:id] Company HARD DELETED: ${company.name} (${id})`);
      
      return res.json({
        message: 'Company permanently deleted',
        companyId: id
      });
    } else {
      // Soft delete - just suspend
      company.status = 'suspended';
      company.updatedAt = new Date();
      await company.save();

      logger.info(`[DELETE /companies/:id] Company suspended: ${company.name} (${id})`);
      
      return res.json({
        message: 'Company suspended successfully',
        company: {
          id: company._id,
          name: company.name,
          status: company.status
        }
      });
    }
  } catch (error) {
    logger.error('[DELETE /companies/:id] Error deleting company:', error);
    res.status(500).json({ 
      error: 'Internal server error',
      message: 'Failed to delete company' 
    });
  }
});

/**
 * POST /api/admin/companies/:id/support-account
 * Create additional support account or reset password
 */
router.post('/:id/support-account', requireJwtAuth, requireSuperAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({ 
        error: 'Validation failed',
        message: 'Email is required' 
      });
    }

    const company = await Company.findById(id);
    if (!company) {
      return res.status(404).json({ 
        error: 'Not found',
        message: 'Company not found' 
      });
    }

    // Check if user already exists
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(409).json({ 
        error: 'Conflict',
        message: 'User with this email already exists' 
      });
    }

    // Create support account
    const supportAccount = await createSupportAccount(company._id, email);

    // Add to company's adminUsers
    await Company.findByIdAndUpdate(
      company._id,
      { $push: { adminUsers: supportAccount.userId } }
    );

    res.status(201).json({
      message: 'Support account created successfully',
      supportAccount: {
        email: supportAccount.email,
        password: supportAccount.password,
        userId: supportAccount.userId,
        note: 'Save this password securely. It will not be shown again.',
      }
    });
  } catch (error) {
    logger.error('[POST /companies/:id/support-account] Error:', error);
    res.status(500).json({ 
      error: 'Internal server error',
      message: 'Failed to create support account' 
    });
  }
});

module.exports = router;
