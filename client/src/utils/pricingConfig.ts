// extension-labs Pricing Plans Configuration
// This file centralizes all pricing logic to ensure consistency across the system

export interface PricingPlan {
  id: 'basic' | 'pro' | 'enterprise';
  name: string;
  price: number; // Monthly price per user in EUR
  annualDiscount: number; // Percentage discount for annual billing
  color: string;
  popular?: boolean;
  features: string[];
  limits: {
    dailyRequests: number;
    monthlyTokens: number;
    premiumModelAccess: boolean;
    supportLevel: 'email' | 'chat' | 'dedicated';
    customIntegrations: boolean;
    apiAccess: boolean;
    advancedAnalytics: boolean;
    slaGuarantee: boolean;
  };
}

export const PRICING_PLANS: Record<string, PricingPlan> = {
  basic: {
    id: 'basic',
    name: 'Basic',
    price: 25,
    annualDiscount: 0.15, // 15% discount
    color: 'green',
    features: [
      'Basic AI Access',
      'Standard Support',
      '50 Requests/Day',
      'Email Support',
      '500K Monthly Tokens',
      'Basic Analytics'
    ],
    limits: {
      dailyRequests: 50,
      monthlyTokens: 500000,
      premiumModelAccess: false,
      supportLevel: 'email',
      customIntegrations: false,
      apiAccess: false,
      advancedAnalytics: false,
      slaGuarantee: false
    }
  },
  pro: {
    id: 'pro',
    name: 'Pro',
    price: 45,
    annualDiscount: 0.20, // 20% discount
    color: 'blue',
    popular: true,
    features: [
      'Advanced AI Models',
      'Priority Support',
      '200 Requests/Day',
      'Chat Support',
      '2M Monthly Tokens',
      'Premium Model Access',
      'Custom Integrations',
      'Advanced Analytics'
    ],
    limits: {
      dailyRequests: 200,
      monthlyTokens: 2000000,
      premiumModelAccess: true,
      supportLevel: 'chat',
      customIntegrations: true,
      apiAccess: true,
      advancedAnalytics: true,
      slaGuarantee: false
    }
  },
  enterprise: {
    id: 'enterprise',
    name: 'Enterprise',
    price: 75,
    annualDiscount: 0.25, // 25% discount
    color: 'purple',
    features: [
      'All AI Models',
      '24/7 Support',
      'Unlimited Requests',
      'Dedicated Account Manager',
      '10M Monthly Tokens',
      'Custom Development',
      'SLA Guarantee',
      'White-label Options',
      'Advanced Security'
    ],
    limits: {
      dailyRequests: -1, // Unlimited
      monthlyTokens: 10000000,
      premiumModelAccess: true,
      supportLevel: 'dedicated',
      customIntegrations: true,
      apiAccess: true,
      advancedAnalytics: true,
      slaGuarantee: true
    }
  }
};

// Pricing calculation utilities
export class PricingCalculator {
  static calculateMonthlyCost(planId: string, userCount: number): number {
    const plan = PRICING_PLANS[planId] || PRICING_PLANS['pro']; // Default to 'pro' if invalid
    if (!plan) {
      console.warn(`Invalid plan ID: ${planId}, defaulting to 'pro'`);
      return PRICING_PLANS['pro'].price * userCount;
    }
    
    return plan.price * userCount;
  }

  static calculateAnnualCost(planId: string, userCount: number): number {
    const plan = PRICING_PLANS[planId] || PRICING_PLANS['pro']; // Default to 'pro' if invalid
    if (!plan) {
      console.warn(`Invalid plan ID: ${planId}, defaulting to 'pro'`);
      return PRICING_PLANS['pro'].price * userCount * 12 * 0.85; // 15% annual discount
    }
    
    const monthlyCost = plan.price * userCount;
    const annualCost = monthlyCost * 12;
    const discount = annualCost * plan.annualDiscount;
    
    return annualCost - discount;
  }

  static calculateDepartmentCost(planId: string, departmentUserCount: number, billingPeriod: 'monthly' | 'annual' = 'monthly'): number {
    if (billingPeriod === 'annual') {
      return this.calculateAnnualCost(planId, departmentUserCount) / 12;
    }
    return this.calculateMonthlyCost(planId, departmentUserCount);
  }

  static getPlanById(planId: string): PricingPlan {
    const plan = PRICING_PLANS[planId] || PRICING_PLANS['pro'];
    if (!plan) {
      console.warn(`Invalid plan ID: ${planId}, defaulting to 'pro'`);
      return PRICING_PLANS['pro'];
    }
    return plan;
  }

  static getAllPlans(): PricingPlan[] {
    return Object.values(PRICING_PLANS);
  }

  static getDiscountedPrice(planId: string, billingPeriod: 'monthly' | 'annual' = 'monthly'): number {
    const plan = PRICING_PLANS[planId] || PRICING_PLANS['pro'];
    if (!plan) {
      console.warn(`Invalid plan ID: ${planId}, defaulting to 'pro'`);
      const defaultPlan = PRICING_PLANS['pro'];
      return billingPeriod === 'annual' ? Math.round(defaultPlan.price * (1 - defaultPlan.annualDiscount)) : defaultPlan.price;
    }
    
    if (billingPeriod === 'annual') {
      return Math.round(plan.price * (1 - plan.annualDiscount));
    }
    
    return plan.price;
  }

  static calculateSavings(planId: string, userCount: number): number {
    const plan = PRICING_PLANS[planId] || PRICING_PLANS['pro'];
    if (!plan) {
      console.warn(`Invalid plan ID: ${planId}, defaulting to 'pro'`);
      const defaultPlan = PRICING_PLANS['pro'];
      const monthlyTotal = defaultPlan.price * userCount * 12;
      const annualTotal = this.calculateAnnualCost('pro', userCount);
      return monthlyTotal - annualTotal;
    }
    
    const monthlyTotal = plan.price * userCount * 12;
    const annualTotal = this.calculateAnnualCost(planId, userCount);
    
    return monthlyTotal - annualTotal;
  }
}

// Budget allocation per plan (percentage of monthly cost)
export const PLAN_BUDGET_ALLOCATION = {
  basic: {
    premiumModels: 0.2,  // 20% for premium models
    costOptimized: 0.8   // 80% for cost-optimized models
  },
  pro: {
    premiumModels: 0.4,  // 40% for premium models
    costOptimized: 0.6   // 60% for cost-optimized models
  },
  enterprise: {
    premiumModels: 0.6,  // 60% for premium models
    costOptimized: 0.4   // 40% for cost-optimized models
  }
};

export default {
  PRICING_PLANS,
  PricingCalculator,
  PLAN_BUDGET_ALLOCATION
};