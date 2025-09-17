# LIBRECHAT PRICING TIER SYSTEM - ARCHITECTURE DOCUMENT

## EXECUTIVE SUMMARY

This document outlines the technical architecture for implementing a three-tier pricing system in the LibreChat Admin Panel. The system will control feature access while maintaining full backward compatibility and providing robust fallback mechanisms.

## ARCHITECTURE OVERVIEW

### Current System Analysis (From UX Report)
The existing admin panel consists of:

**Core Components:**
- `AdminDashboard.tsx` - Main dashboard with tabs and metrics
- `UserManagement.tsx` - Complete user CRUD operations
- `BudgetsView.tsx` - Financial management and tracking
- `AnalyticsView.tsx` - Usage analytics and reporting
- `UniversitySidePanel.tsx` - Navigation sidebar
- `UniversityView.tsx` - Main container with auth

**Design System:**
- Tailwind CSS with custom CSS variables
- Responsive design with mobile-first approach
- Consistent component library with metrics cards, tables, modals
- Dark mode support and accessibility features

### Proposed Tier System Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                     PRICING TIER SYSTEM                        │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐ │
│  │   TIER DETECT  │  │  FEATURE FLAGS  │  │  ACCESS CONTROL │ │
│  │                 │  │                 │  │                 │ │
│  │ • Environment   │  │ • Tier-based    │  │ • HOC Wrappers  │ │
│  │ • Config Files  │  │ • Feature Maps  │  │ • Graceful      │ │
│  │ • API Service   │  │ • Fallbacks     │  │ • Error States  │ │
│  │ • Default Logic  │  │ • Caching       │  │ • Loading       │ │
│  └─────────────────┘  └─────────────────┘  └─────────────────┘ │
│                                                                 │
│  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐ │
│  │   API ENDPOINTS │  │   COMPONENTS    │  │   LOGGING &     │ │
│  │                 │  │                 │  │   MONITORING    │ │
│  │ • Tier Update  │  │ • TierProvider  │  │ • Error Logs    │ │
│  │ • Status Check  │  │ • FeatureGate   │  │ • Fallback     │ │
│  │ • Config Refresh│  │ • UpgradePrompt │  │ • Metrics       │ │
│  │ • Health Check  │  │ • TierStatus    │  │ • Audit Trail   │ │
│  └─────────────────┘  └─────────────────┘  └─────────────────┘ │
└─────────────────────────────────────────────────────────────────┘
```

## FILE STRUCTURE PLAN

### New Files to Create
```
src/
├── admin/
│   ├── pricing/
│   │   ├── TierProvider.tsx          # React Context for tier state
│   │   ├── FeatureGate.tsx           # HOC for access control
│   │   ├── UpgradePrompt.tsx         # Component for restricted features
│   │   ├── TierStatus.tsx           # Debug component
│   │   └── types.ts                 # TypeScript interfaces
│   ├── hooks/
│   │   ├── usePricingTier.ts         # Custom hook for tier detection
│   │   ├── useFeatureAccess.ts       # Custom hook for feature checking
│   │   └── useTierConfig.ts          # Custom hook for config management
│   ├── services/
│   │   ├── tierService.ts            # Tier detection and caching
│   │   ├── configService.ts          # Configuration management
│   │   └── apiService.ts             # External API integration
│   ├── utils/
│   │   ├── featureFlags.ts          # Feature flag definitions
│   │   ├── accessControl.ts         # Access control utilities
│   │   ├── constants.ts             # Tier constants
│   │   └── fallbacks.ts             # Fallback mechanism utilities
│   ├── middleware/
│   │   └── tierMiddleware.ts        # API route middleware
│   └── config/
│       ├── tierConfig.json          # Local tier configuration
│       └── fallbackConfig.json      # Emergency fallback config
└── api/
    ├── routes/
    │   └── admin/
    │       ├── tier.js               # Tier management endpoints
    │       └── config.js              # Configuration endpoints
    └── middleware/
        ├── tierAuth.js              # Authentication middleware
        └── rateLimit.js             # Rate limiting middleware
```

## COMPONENT MODIFICATION STRATEGY

### 1. AdminDashboard.tsx Modifications

**Current Structure (from UX Report):**
```typescript
// Current tabs
const tabs = ['overview', 'users', 'analytics', 'models', 'departments', 'budget'];

// Current metric cards
const metrics = [
  { title: 'Total Users', value: overview.totalUsers },
  { title: 'Total Cost', value: overview.totalCost },
  { title: 'Total Requests', value: overview.totalRequests },
  { title: 'Performance', value: overview.averageLatency }
];
```

**Proposed Tier-Based Modifications:**
```typescript
// Tier-based tab access
const TIER_TABS = {
  basic: ['overview'],
  professional: ['overview', 'users', 'analytics'],
  enterprise: ['all']
};

// Tier-based metric cards
const TIER_METRICS = {
  basic: [
    { title: 'Total Users', value: overview.totalUsers },
    { title: 'Total Requests', value: overview.totalRequests },
    { title: 'Current Month Cost', value: overview.currentMonthCost }
  ],
  professional: ['all'], // All current metrics
  enterprise: ['all']
};
```

### 2. UserManagement.tsx Modifications

**Current Features (from UX Report):**
- Complete user CRUD operations
- Advanced filtering and search
- Quota management modals
- Export capabilities
- Role-based access control

**Proposed Tier Restrictions:**
```typescript
const USER_MANAGEMENT_FEATURES = {
  basic: {
    allowed: ['view_users', 'add_remove_users', 'basic_department_assignment'],
    restricted: ['quota_management', 'advanced_filtering', 'export_users']
  },
  professional: {
    allowed: ['all'],
    restricted: []
  },
  enterprise: {
    allowed: ['all'],
    restricted: []
  }
};
```

### 3. UniversitySidePanel.tsx Modifications

**Current Menu Items (from UX Report):**
```typescript
const menuItems = [
  { id: 'overview', label: 'Overview', icon: BarChart3 },
  { id: 'users', label: 'User Management', icon: Users },
  { id: 'departments', label: 'Departments', icon: Building2 },
  { id: 'analytics', label: 'Analytics', icon: TrendingUp },
  { id: 'budgets', label: 'Budget Control', icon: DollarSign },
  { id: 'settings', label: 'Settings', icon: Settings }
];
```

**Proposed Tier-Based Filtering:**
```typescript
const TIER_MENU_ITEMS = {
  basic: ['overview', 'users'],
  professional: ['overview', 'users', 'analytics', 'departments'],
  enterprise: ['all']
};
```

## TECHNICAL IMPLEMENTATION DETAILS

### 1. Tier Detection System

**Detection Hierarchy:**
```typescript
// Tier detection priority order
const DETECTION_METHODS = [
  { name: 'environment', method: detectFromEnvironment },
  { name: 'config_file', method: detectFromConfigFile },
  { name: 'api_service', method: detectFromApiService },
  { name: 'fallback', method: useEnterpriseFallback }
];

// Fallback: Default to enterprise for safety
const SAFETY_FALLBACK = 'enterprise';
```

### 2. Feature Flag System

**Feature Map Structure:**
```typescript
interface FeatureFlags {
  dashboard: {
    tabs: string[];
    metrics: string[];
    charts: boolean;
  };
  userManagement: {
    features: string[];
    advancedFilters: boolean;
    quotaManagement: boolean;
  };
  analytics: {
    enabled: boolean;
    advancedCharts: boolean;
    exportData: boolean;
  };
  budgets: {
    enabled: boolean;
    advanced: boolean;
    forecasting: boolean;
  };
  sidebar: {
    items: string[];
  };
}

const TIER_FEATURES: Record<string, FeatureFlags> = {
  basic: {
    dashboard: {
      tabs: ['overview'],
      metrics: ['total_users', 'total_requests', 'current_month_cost'],
      charts: false
    },
    userManagement: {
      features: ['view_users', 'add_remove_users'],
      advancedFilters: false,
      quotaManagement: false
    },
    analytics: {
      enabled: false,
      advancedCharts: false,
      exportData: false
    },
    budgets: {
      enabled: false,
      advanced: false,
      forecasting: false
    },
    sidebar: {
      items: ['overview', 'users']
    }
  },
  professional: {
    dashboard: {
      tabs: ['overview', 'users', 'analytics'],
      metrics: ['all'],
      charts: true
    },
    userManagement: {
      features: ['all'],
      advancedFilters: true,
      quotaManagement: true
    },
    analytics: {
      enabled: true,
      advancedCharts: true,
      exportData: true
    },
    budgets: {
      enabled: true,
      advanced: false,
      forecasting: false
    },
    sidebar: {
      items: ['overview', 'users', 'analytics', 'departments']
    }
  },
  enterprise: {
    dashboard: {
      tabs: ['all'],
      metrics: ['all'],
      charts: true
    },
    userManagement: {
      features: ['all'],
      advancedFilters: true,
      quotaManagement: true
    },
    analytics: {
      enabled: true,
      advancedCharts: true,
      exportData: true
    },
    budgets: {
      enabled: true,
      advanced: true,
      forecasting: true
    },
    sidebar: {
      items: ['all']
    }
  }
};
```

### 3. Access Control HOC

**FeatureGate Component:**
```typescript
interface FeatureGateProps {
  feature: string;
  tier: string;
  fallback?: React.ReactNode;
  children: React.ReactNode;
}

const FeatureGate: React.FC<FeatureGateProps> = ({
  feature,
  tier,
  fallback = <UpgradePrompt feature={feature} />,
  children
}) => {
  const hasAccess = checkFeatureAccess(feature, tier);
  
  return hasAccess ? <>{children}</> : <>{fallback}</>;
};
```

### 4. API Endpoints Design

**Required Endpoints:**
```typescript
// Tier management
POST /api/admin/tier/update - Update pricing tier
GET /api/admin/tier/current - Get current tier status
GET /api/admin/tier/features - Get available features for current tier
POST /api/admin/config/refresh - Force refresh tier config

// Health monitoring
GET /api/admin/health - Health check with tier info
GET /api/admin/metrics - Tier-related metrics and usage

// Security middleware
const tierAuth = require('../middleware/tierAuth');
const rateLimit = require('../middleware/rateLimit');

// Protected routes with authentication and rate limiting
router.post('/tier/update', tierAuth, rateLimit(10), tierController.updateTier);
```

## ERROR HANDLING STRATEGY

### Fallback Hierarchy
```typescript
// Comprehensive fallback system
const FALLBACK_STRATEGY = {
  tierDetection: {
    level1: 'environment_variable',
    level2: 'config_file',
    level3: 'api_service',
    level4: 'enterprise_fallback' // SAFETY: Always default to enterprise
  },
  featureAccess: {
    level1: 'tier_based_check',
    level2: 'cached_features',
    level3: 'allow_access' // SAFETY: Allow access if check fails
  },
  componentRendering: {
    level1: 'render_with_restrictions',
    level2: 'show_upgrade_prompt',
    level3: 'render_full_access' // SAFETY: Never break functionality
  }
};
```

### Error Categories
```typescript
enum ErrorCategory {
  TIER_DETECTION_FAILED = 'TIER_DETECTION_FAILED',
  FEATURE_FLAG_ERROR = 'FEATURE_FLAG_ERROR',
  API_CALL_FAILED = 'API_CALL_FAILED',
  CONFIG_ERROR = 'CONFIG_ERROR',
  COMPONENT_ERROR = 'COMPONENT_ERROR'
}

interface TierError extends Error {
  category: ErrorCategory;
  tier?: string;
  feature?: string;
  fallbackUsed: boolean;
  timestamp: string;
}
```

## TESTING STRATEGY

### Test Categories
1. **Unit Tests:** Individual function testing
2. **Integration Tests:** Component interaction testing
3. **Tier Testing:** All three tiers verification
4. **Fallback Testing:** Failure scenario testing
5. **Performance Tests:** Tier detection performance impact

### Test Scenarios
```typescript
// Test scenarios
const TEST_SCENARIOS = [
  {
    name: 'Basic Tier - Dashboard Access',
    tier: 'basic',
    component: 'AdminDashboard',
    expected: ['overview tab only', 'basic metrics', 'no advanced features']
  },
  {
    name: 'Professional Tier - Analytics Access',
    tier: 'professional', 
    component: 'AnalyticsView',
    expected: ['full analytics', 'no forecasting', 'export enabled']
  },
  {
    name: 'Enterprise Tier - Full Access',
    tier: 'enterprise',
    component: 'All',
    expected: ['unrestricted access', 'all features enabled']
  },
  {
    name: 'Fallback - Tier Detection Failure',
    tier: 'failed_detection',
    component: 'All',
    expected: ['enterprise access granted', 'error logged']
  }
];
```

## IMPLEMENTATION PHASES

### Phase 1: Foundation (Week 1-2)
1. Create tier detection and caching system
2. Implement feature flag definitions
3. Build access control utilities
4. Set up error handling and logging

### Phase 2: Components (Week 2-3)
1. Create TierProvider and context
2. Build FeatureGate HOC
3. Create UpgradePrompt component
4. Modify existing components with tier restrictions

### Phase 3: API & Security (Week 3-4)
1. Implement secure API endpoints
2. Add authentication middleware
3. Add rate limiting and audit logging
4. Set up monitoring and metrics

### Phase 4: Testing & Documentation (Week 4)
1. Comprehensive testing across all tiers
2. Performance testing
3. Documentation and examples
4. Deployment preparation

## SUCCESS CRITERIA

### Functional Requirements
- ✅ All three tiers work as specified
- ✅ Fallback mechanisms prevent functionality loss
- ✅ Existing features remain intact
- ✅ No breaking changes to current installations

### Technical Requirements
- ✅ API endpoints are secure and rate-limited
- ✅ Comprehensive error handling and logging
- ✅ Performance impact is minimal (<100ms overhead)
- ✅ Component layouts remain stable

### Security Requirements
- ✅ API key authentication implemented
- ✅ Input validation and sanitization
- ✅ Audit logging for all tier changes
- ✅ No sensitive data exposure

---

**NEXT STEPS:** Upon approval of this architecture, I will proceed with Phase 1 implementation, starting with the tier detection system and feature flag infrastructure.