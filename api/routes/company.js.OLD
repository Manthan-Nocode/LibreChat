const express = require('express');
const router = express.Router();
const requireJwtAuth = require('~/server/middleware/requireJwtAuth');
const Company = require('~/models/company/Company');

/**
 * GET /api/company/current
 * Get current user's company with branding
 */
router.get('/current', requireJwtAuth, async (req, res) => {
  try {
    if (!req.user.companyId) {
      return res.json({ company: null });
    }

    const company = await Company.findById(req.user.companyId)
      .select('name domain branding status')
      .lean();

    if (!company) {
      return res.status(404).json({ error: 'Company not found' });
    }

    // Return branding with defaults
    const branding = {
      appTitle: company.branding?.appTitle || 'LibreChat',
      companyName: company.branding?.companyName || company.name,
      logo: company.branding?.logo,
      favicon: company.branding?.favicon,
      primaryColor: company.branding?.primaryColor || '#10a37f',
      secondaryColor: company.branding?.secondaryColor,
      headerText: company.branding?.headerText,
      footerText: company.branding?.footerText
    };

    res.json({
      company: {
        id: company._id,
        name: company.name,
        domain: company.domain,
        status: company.status,
        branding
      }
    });
  } catch (error) {
    console.error('Error fetching company:', error);
    res.status(500).json({ error: 'Failed to fetch company' });
  }
});

module.exports = router;
