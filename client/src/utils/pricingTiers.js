/**
 * Logical Pricing Tier System - Single Source of Truth
 * 
 * Follows fail-safe principles: Always default to allow, never break functionality
 * 
 * TIER STRUCTURE:
 * - Basic (€25/seat): Core features only
 * - Professional (€45/seat): Core + Analytics + Advanced features  
 * - Enterprise (€75/seat): All features + Budget management
 */

export const PRICING_TIERS = {
  basic: {
    price: 25,
    features: {
      dashboard: ['overview'],
      sidebar: ['overview', 'users'],
      components: ['userManagement'],
      advanced: false,
      budgetManagement: false,
      analytics: false
    }
  },
  professional: {
    price: 45,
    features: {
      dashboard: ['overview', 'analytics'],
      sidebar: ['overview', 'users', 'analytics'],
      components: ['userManagement', 'analytics'],
      advanced: true,
      budgetManagement: false,
      analytics: true
    }
  },
  enterprise: {
    price: 75,
    features: {
      dashboard: ['overview', 'analytics', 'budgets'],
      sidebar: ['overview', 'users', 'analytics', 'budgets'],
      components: ['userManagement', 'analytics', 'budgets'],
      advanced: true,
      budgetManagement: true,
      analytics: true
    }
  }
};

/**
 * Pure function for feature checking with fail-safe logic
 * @param {string} tier - Current tier (basic, professional, enterprise)
 * @param {string} featureName - Feature to check
 * @returns {boolean} Always true if check fails (fail-safe principle)
 */
export const hasFeature = (tier, featureName) => {
  try {
    // If tier is invalid or feature doesn't exist, default to allow
    if (!tier || !PRICING_TIERS[tier]) {
      console.warn(`Invalid tier "${tier}", defaulting to allow access`);
      return true;
    }
    
    const featureValue = PRICING_TIERS[tier].features[featureName];
    
    // If feature doesn't exist in config, default to allow
    if (featureValue === undefined) {
      console.warn(`Unknown feature "${featureName}", defaulting to allow access`);
      return true;
    }
    
    return featureValue;
  } catch (error) {
    console.warn('Feature check failed, defaulting to allow access:', error);
    return true; // Fail-safe: never break functionality
  }
};

/**
 * Logical tier detection with hierarchical fallback
 * Priority: Environment → Local Storage → API → Enterprise (fail-safe)
 * @returns {string} Detected tier, defaults to 'enterprise'
 */
export const detectTier = () => {
  const detectionMethods = [
    // Method 1: Environment variable
    () => {
      const envTier = process.env.REACT_APP_PRICING_TIER || process.env.PRICING_TIER;
      if (envTier && PRICING_TIERS[envTier]) {
        console.log(`Tier detected from environment: ${envTier}`);
        return envTier;
      }
      return null;
    },
    
    // Method 2: Local storage
    () => {
      if (typeof window !== 'undefined') {
        try {
          const storedTier = localStorage.getItem('pricing_tier');
          if (storedTier && PRICING_TIERS[storedTier]) {
            console.log(`Tier detected from localStorage: ${storedTier}`);
            return storedTier;
          }
        } catch (e) {
          console.warn('Failed to read tier from localStorage:', e);
        }
      }
      return null;
    },
    
    // Method 3: API (async fallback handled by caller)
    () => {
      // This would be implemented with async API call
      // For now, return null to trigger final fallback
      return null;
    }
  ];
  
  // Try each method in order
  for (const method of detectionMethods) {
    try {
      const result = method();
      if (result && PRICING_TIERS[result]) {
        return result;
      }
    } catch (error) {
      console.warn('Tier detection method failed:', error);
      continue; // Try next method
    }
  }
  
  // Ultimate fail-safe: Default to enterprise
  console.log('All tier detection methods failed, defaulting to enterprise');
  return 'enterprise';
};

/**
 * Get available tabs for dashboard based on tier
 * @param {string} tier - Current tier
 * @returns {string[]} Array of allowed tab names
 */
export const getAvailableTabs = (tier) => {
  try {
    const allTabs = ['overview', 'users', 'analytics', 'budgets'];
    const allowedTabs = PRICING_TIERS[tier]?.features.dashboard || ['overview'];
    return allTabs.filter(tab => allowedTabs.includes(tab));
  } catch (error) {
    console.warn('Failed to get available tabs, defaulting to all:', error);
    return ['overview', 'users', 'analytics', 'budgets']; // Fail-safe
  }
};

/**
 * Get available sidebar items based on tier
 * @param {string} tier - Current tier
 * @returns {string[]} Array of allowed sidebar items
 */
export const getAvailableSidebarItems = (tier) => {
  try {
    const allItems = ['overview', 'users', 'analytics', 'budgets'];
    const allowedItems = PRICING_TIERS[tier]?.features.sidebar || ['overview'];
    return allItems.filter(item => allowedItems.includes(item));
  } catch (error) {
    console.warn('Failed to get available sidebar items, defaulting to all:', error);
    return ['overview', 'users', 'analytics', 'budgets']; // Fail-safe
  }
};

/**
 * Update tier in local storage
 * @param {string} newTier - New tier to set
 * @returns {boolean} Success status
 */
export const updateTier = (newTier) => {
  try {
    if (!PRICING_TIERS[newTier]) {
      console.warn(`Invalid tier "${newTier}" provided for update`);
      return false;
    }
    
    if (typeof window !== 'undefined') {
      localStorage.setItem('pricing_tier', newTier);
      console.log(`Tier updated to: ${newTier}`);
      return true;
    }
    return false;
  } catch (error) {
    console.warn('Failed to update tier in localStorage:', error);
    return false;
  }
};

/**
 * Get current tier (cached or detected)
 * @returns {string} Current tier
 */
export const getCurrentTier = () => {
  try {
    // Try cached version first
    if (typeof window !== 'undefined') {
      const cached = localStorage.getItem('pricing_tier_current');
      if (cached && PRICING_TIERS[cached]) {
        return cached;
      }
    }
    
    // Detect fresh tier
    const detected = detectTier();
    
    // Cache it
    if (typeof window !== 'undefined') {
      localStorage.setItem('pricing_tier_current', detected);
    }
    
    return detected;
  } catch (error) {
    console.warn('Failed to get current tier, defaulting to enterprise:', error);
    return 'enterprise';
  }
};

/**
 * Clear tier cache (force fresh detection)
 */
export const clearTierCache = () => {
  try {
    if (typeof window !== 'undefined') {
      localStorage.removeItem('pricing_tier_current');
    }
  } catch (error) {
    console.warn('Failed to clear tier cache:', error);
  }
};