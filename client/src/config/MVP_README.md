# University AI MVP Configuration

## Overview

The University AI admin panel is built with a feature flag system that allows for controlled release of functionality. This document explains how to manage MVP vs Full feature sets.

## MVP Mode

**Current Status: ENABLED**

MVP mode shows only the essential features needed for initial deployment:

### ✅ MVP Features (Currently Visible)
- **Overview Dashboard** - System metrics and status
- **User Management** - Add/edit/remove users and roles  
- **Budget Control** - Set spending limits per department
- **Compliance** - Basic audit trails and monitoring

### 🚧 Hidden Features (Coming in Next Release)
- **Analytics** - Advanced usage analytics and reporting
- **Advanced Reports** - Custom report generation
- **System Settings** - Advanced configuration options

## Configuration Files

### `/client/src/config/mvp.ts`
Central configuration file that controls all feature flags.

```typescript
export const MVP_CONFIG = {
  MVP_MODE: true, // Set to false for full feature release
  features: {
    // Core MVP features
    overview: true,
    userManagement: true, 
    budgetControl: true,
    compliance: true,
    
    // Future features  
    analytics: false,
    advancedReports: false,
    systemSettings: false,
  }
};
```

## Enabling Full Features

### For Production Release
1. Set `MVP_CONFIG.MVP_MODE = false` in `/client/src/config/mvp.ts`
2. Restart the frontend application
3. All features will become visible

### For Development Testing
1. Set `MVP_CONFIG.development.showAllFeatures = true`
2. Features will be visible only in development mode

### Individual Feature Control
Enable specific features by setting them to `true` in `MVP_CONFIG.features`:

```typescript
features: {
  analytics: true, // Enable analytics
  advancedReports: true, // Enable reports
  // etc...
}
```

## Technical Implementation

### Components Affected
- `UniversitySidePanel.tsx` - Navigation menu filtering
- `Dashboard.tsx` - Route-level access control
- Individual feature components (shows "Coming Soon" message)

### Code Structure
- **Non-destructive**: All code remains in place
- **Flag-controlled**: Features are hidden via configuration
- **User-friendly**: Hidden features show informative messages
- **Scalable**: Easy to enable features for gradual rollout

## Development Features

### Feature Indicators
When `showFeatureFlags = true` in development, the sidebar footer shows:
- Current mode (MVP/Full)
- Feature count (e.g., "4/7 features")

### Quick Testing
```typescript
// Show all features in development
MVP_CONFIG.development.showAllFeatures = true;

// Show feature indicators
MVP_CONFIG.development.showFeatureFlags = true;
```

## Deployment Notes

### MVP Deployment
- Focuses user attention on core functionality
- Reduces training overhead
- Minimizes support complexity
- Faster user adoption

### Full Feature Deployment
- Complete administrative capabilities
- Advanced reporting and analytics
- Full system configuration
- Enterprise-ready feature set

## Current University Admin Panel URL
**MVP Version**: http://localhost:3090/d/university

## Next Steps
1. Complete MVP testing and deployment
2. Gather user feedback on core features
3. Enable advanced features based on user needs
4. Plan training for full feature rollout