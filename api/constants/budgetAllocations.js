/**
 * Budget allocation constants for University system
 * Ensures consistent allocation percentages across all services
 */

// Budget allocation percentages (must sum to 1.0)
exports.BUDGET_ALLOCATIONS = {
  PREMIUM: 0.6,      // 60% for premium models
  COST_OPTIMIZED: 0.3, // 30% for cost-optimized models
  EMERGENCY: 0.1      // 10% for emergency/emerging needs
};

// Validate that allocations sum to 100%
exports.validateAllocations = function() {
  const total = this.BUDGET_ALLOCATIONS.PREMIUM + 
                this.BUDGET_ALLOCATIONS.COST_OPTIMIZED + 
                this.BUDGET_ALLOCATIONS.EMERGENCY;
  
  if (Math.abs(total - 1.0) > 0.001) {
    throw new Error(`Budget allocations must sum to 100%, current total: ${(total * 100).toFixed(1)}%`);
  }
  
  return true;
};

// Calculate allocations for a given budget amount
exports.calculateAllocations = function(totalBudget) {
  exports.validateAllocations();
  
  const premium = Math.floor(totalBudget * exports.BUDGET_ALLOCATIONS.PREMIUM);
  const costOptimized = Math.floor(totalBudget * exports.BUDGET_ALLOCATIONS.COST_OPTIMIZED);
  const emergency = totalBudget - premium - costOptimized; // Remainder goes to emergency
  
  return {
    total: totalBudget,
    premium,
    costOptimized,
    emergency
  };
};

// Token limit constants
exports.TOKEN_LIMITS = {
  MAX_TOKENS_PER_USER: 1000000, // 1M token cap per user
  DEFAULT_DAILY_TOKENS: 50000   // Default daily token allocation
};