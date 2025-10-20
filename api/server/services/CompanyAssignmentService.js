// Company Assignment Helper
// This will be added as a service to handle company and business unit assignment

const mongoose = require('mongoose');

/**
 * Assigns companyId to user based on email domain or environment settings
 * @param {string} email - User email
 * @param {Object} userData - User data object to modify
 * @returns {Promise<Object>} Updated user data with companyId
 */
async function assignCompanyId(email, userData) {
    try {
        const db = mongoose.connection.db;
        const companiesCollection = db.collection('companies');
        
        // Get email domain
        const emailDomain = email.split('@')[1]?.toLowerCase();
        
        // First try to find company by domain
        let company = await companiesCollection.findOne({ domain: emailDomain });
        
        // If no domain match, try to find default company (Extension Labs)
        if (!company) {
            company = await companiesCollection.findOne({ 
                $or: [
                    { name: 'Extension Labs' },
                    { domain: 'extensionlabs.ai' },
                    { domain: 'company.com' },
                    { type: 'enterprise' },
                    { 'settings.autoAssignUsers': true }
                ]
            });
        }
        
        // If still no company, create or use environment default
        if (!company) {
            const defaultCompanyId = process.env.DEFAULT_COMPANY_ID;
            if (defaultCompanyId) {
                company = { _id: new mongoose.Types.ObjectId(defaultCompanyId) };
            }
        }
        
        if (company) {
            userData.companyId = company._id;
            console.log(`[CompanyAssignment] Assigned companyId ${company._id} to ${email}`);
        } else {
            console.warn(`[CompanyAssignment] No company found for ${email}, user will not have companyId`);
        }
        
        return userData;
        
    } catch (error) {
        console.error('[CompanyAssignment] Error assigning companyId:', error);
        return userData; // Return unchanged data on error
    }
}

/**
 * Gets available business units for a company
 * @param {string} companyId - Company ID
 * @returns {Promise<Array>} Array of available business units
 */
async function getAvailableBusinessUnits(companyId) {
    try {
        const db = mongoose.connection.db;
        const companiesCollection = db.collection('companies');
        
        const company = await companiesCollection.findOne({ _id: new mongoose.Types.ObjectId(companyId) });
        
        if (company && company.settings && company.settings.availableBusinessUnits) {
            return company.settings.availableBusinessUnits;
        }
        
        // Default business units if company doesn't have specific ones
        return [
            'Finance',
            'Technology', 
            'Operations',
            'Marketing',
            'Sales',
            'HR',
            'Consulting',
            'Strategy',
            'Engineering'
        ];
        
    } catch (error) {
        console.error('[CompanyAssignment] Error getting business units:', error);
        return ['Operations']; // Safe default
    }
}

/**
 * Checks if business unit approval is required for a company
 * @param {string} companyId - Company ID
 * @param {string} userRole - User role
 * @returns {Promise<boolean>} True if approval is required
 */
async function isBusinessUnitApprovalRequired(companyId, userRole) {
    try {
        const db = mongoose.connection.db;
        const companiesCollection = db.collection('companies');
        
        const company = await companiesCollection.findOne({ _id: new mongoose.Types.ObjectId(companyId) });
        
        if (!company || !company.settings) {
            return false; // Default to no approval required
        }
        
        const { businessUnitApprovalRequired, autoApproveRoles } = company.settings;
        
        // If approval not required globally, return false
        if (!businessUnitApprovalRequired) {
            return false;
        }
        
        // If user role is in auto-approve list, return false
        if (autoApproveRoles && autoApproveRoles.includes(userRole)) {
            return false;
        }
        
        return true;
        
    } catch (error) {
        console.error('[CompanyAssignment] Error checking approval requirement:', error);
        return false; // Default to no approval on error
    }
}

module.exports = {
    assignCompanyId,
    getAvailableBusinessUnits,
    isBusinessUnitApprovalRequired
};