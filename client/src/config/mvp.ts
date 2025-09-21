/**
 * MVP Configuration
 * 
 * This file controls which features are visible in the University Admin panel.
 * Set MVP_MODE to false to enable all features for full release.
 * 
 * Individual features can also be controlled for granular release management.
 */

export const MVP_CONFIG = {
  // Master MVP switch - set to false to enable all features
  MVP_MODE: false,
  
  // Individual feature flags (only used when MVP_MODE is true)
  features: {
    // Core MVP Features (always visible)
    overview: true,
    userManagement: true,
    budgetControl: true, 
    compliance: true,
    financial: true, // Financial Management - subscription and billing
    
    // Future Release Features (hidden in MVP)
    analytics: false,
    advancedReports: false,
    systemSettings: false,
    auditLogs: false,
    integrations: false,
    bulkOperations: false,
    advancedBudgeting: false,
    customDashboards: false,
  },
  
  // Development mode overrides
  development: {
    // Set to true to show all features in development
    showAllFeatures: true,
    // Set to true to show feature flags in UI
    showFeatureFlags: true,
  }
};

/**
 * Check if a feature is enabled based on MVP configuration
 */
export const isFeatureEnabled = (featureName: keyof typeof MVP_CONFIG.features): boolean => {
  if (!MVP_CONFIG.MVP_MODE) {
    return true; // All features enabled when not in MVP mode
  }
  
  if (process.env.NODE_ENV === 'development' && MVP_CONFIG.development.showAllFeatures) {
    return true; // Show all features in development if flag is set
  }
  
  return MVP_CONFIG.features[featureName] || false;
};

/**
 * Get user-facing message for disabled features
 */
export const getFeatureMessage = (featureName: string): { title: string; description: string } => {
  const messages: Record<string, { title: string; description: string }> = {
    analytics: {
      title: "Advanced Analytics - Coming Soon",
      description: "Detailed usage analytics and reporting will be available in the next release."
    },
    advancedReports: {
      title: "Advanced Reports - Coming Soon", 
      description: "Custom report generation and scheduling will be available in the next release."
    },
    systemSettings: {
      title: "System Settings - Coming Soon",
      description: "Advanced system configuration options will be available in the next release."
    },
    default: {
      title: "Feature Coming Soon",
      description: "This feature will be available in a future release."
    }
  };
  
  return messages[featureName] || messages.default;
};