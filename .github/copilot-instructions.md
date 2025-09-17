# ExtensionLabs LibreChat AI Agent Instructions

ExtensionLabs is a sophisticated full-stack multi-model AI chat platform with an advanced university management system and enterprise-grade authentication. This document provides essential architectural knowledge for AI coding agents working on this codebase.

## Project Architecture Overview

### Core Identity & Branding
- **Project Name**: ExtensionLabs (evolved from LibreChat)
- **Version**: v0.8.0-rc2
- **Homepage**: https://extension-labs.com/
- **Database**: ExtensionLabs (MongoDB collection)
- **App Title**: University Extension Labs

### Monorepo Structure
```
ExtensionLabs/
├── api/                    # Express.js backend with university system
├── client/                 # React+TypeScript frontend with Vite
├── packages/              # Shared monorepo packages
│   ├── data-provider/     # Data access layer (v0.0.18)
│   ├── data-schemas/      # Mongoose schemas & models (v0.0.18)
│   ├── api/               # Shared API utilities
│   └── client/            # Shared frontend components
├── config/                # CLI tools and management scripts
├── e2e/                   # Playwright end-to-end tests
└── [Root debugging tools] # Extensive test/debug scripts
```

### Technology Stack
- **Backend**: Node.js/Express.js with MongoDB (Mongoose ODM)
- **Frontend**: React 18 + TypeScript + Vite + Tailwind CSS
- **State Management**: Zustand + Recoil hybrid approach
- **Authentication**: JWT + Session hybrid with Passport.js
- **Real-time**: Socket.io WebSocket integration
- **Search**: MeiliSearch for conversation indexing
- **RAG**: Separate pgvector PostgreSQL container
- **Build**: Rollup + Vite with ESM/CJS dual builds
- **Testing**: Jest + Playwright + React Testing Library
- **Linting**: ESLint 9 + Prettier + TypeScript ESLint
- **Package Management**: NPM workspaces with Bun alternatives

## University Management System (Key Differentiator)

This LibreChat instance has a sophisticated multi-department university system:

### Core Models (`api/models/university/`)
- **Department.js**: Auto-enrollment via email patterns, budget integration, real-time stats
- **UniversityBudget.js**: Multi-tier allocations (premium/cost-optimized/emergency), spending tracking
- **UniversityUsage.js**: Per-request API tracking with model pricing, department attribution
- **UniversityQuota.js**: Daily/monthly limits with role-based defaults

### Authentication Hierarchy (`api/server/middleware/roles/university.js`)
```javascript
const ROLE_HIERARCHY = {
  SUPER_ADMIN: 100,      // Full system control
  ADMIN: 90,             // Platform administration  
  UNIVERSITY_ADMIN: 80,  // University feature access
  DEPARTMENT_ADMIN: 70,  // Department management
  DEPARTMENT_MANAGER: 60,// Department operations
  FACULTY: 50,           // Faculty permissions
  STUDENT: 40,           // Student access
  USER: 10               // Basic user
};
```

### Critical Integration Points
- **JWT Strategy**: `api/strategies/jwtStrategy.js` handles refresh tokens with university role validation
- **Budget Middleware**: `api/server/middleware/quotaValidation.js` enforces spending limits per department
- **Sync Service**: `api/services/departmentSync.js` runs cron jobs for user-department assignment
- **WebSocket Monitors**: Real-time budget alerts in `api/server/websockets/`

## Development Workflows

### Package Management & Dependencies
```bash
# NPM-based workflow
npm run reinstall             # Clean reinstall all dependencies
npm run rebuild:package-lock  # Rebuild package-lock from scratch
npm run update                # Update and rebuild entire project

# Bun-based workflow (faster alternative)
bun run b:reinstall           # Fast dependency reinstall with Bun
bun run b:data                # Build data-provider package
bun run b:mcp                 # Build MCP (Model Context Protocol) package
bun run b:data-schemas        # Build data schemas package
```

### Build System (Monorepo)
```bash
# Package builds (required before frontend)
npm run build:data-provider   # Shared data layer
npm run build:data-schemas    # Database schemas
npm run build:api             # API package
npm run build:client-package  # Shared client components

# Full frontend build
npm run frontend              # Complete build pipeline
npm run frontend:ci           # CI-optimized build
```

### Server Management
```bash
# Development (runs on port 3080)
npm run backend:dev

# Frontend development (port 3090, proxies to 3080)
npm run frontend:dev

# Docker stack (full production environment)
docker compose up -d

# Bun alternatives for faster development
bun run b:api:dev          # Backend with Bun
bun run b:client:dev       # Frontend with Bun
bun run b:reinstall        # Fast dependency reinstall
```

### Database Operations
```bash
# User management CLI tools
npm run create-user          # Interactive user creation
npm run list-users          # View all users with roles
npm run set-balance         # Adjust user token balance
npm run reset-password      # Password reset utility

# Enterprise deployment management  
npm run update:deployed     # Update deployed Docker instance
npm run start:deployed      # Start production containers
npm run stop:deployed       # Stop production containers

# Development utilities
npm run reinstall           # Clean reinstall all dependencies  
npm run b:reinstall         # Fast Bun-based dependency reinstall
npm run upgrade             # LibreChat version upgrade
```

### University System Debugging
```bash
# Custom scripts in root directory
node check-user-db.js           # Verify user data
node fix-elena-role.js          # Role assignment fixes  
node create-test-users.js       # Generate test university users
node debug-auth-final.js        # JWT token validation

# Enterprise test suites (comprehensive debugging)
node test-university-comprehensive.js  # Full system validation
node test-authentication-system.js     # Auth flow testing
node test-admin-panel.js              # Admin interface testing
node test-websocket-stability.js      # Real-time connection testing

# Admin role management
node config/make-admin.js        # Promote user to admin
node set-university-admin.js     # Set university admin privileges
```

## Configuration Architecture

### Environment Configuration (`.env`)
- **API Keys**: OpenAI, WebSearch providers (SERPER, FIRECRAWL, JINA)  
- **Database**: MONGO_URI, MEILI_MASTER_KEY for search
- **Auth**: JWT_SECRET, JWT_REFRESH_SECRET with 7d/30d expiry
- **University**: Custom role mappings, department budget defaults

### LibreChat Config (`librechat.yaml`)
```yaml
# Model display customization
endpoints:
  openAI:
    models:
      gpt-5-nano:
        modelDisplayLabel: 'Smart Model'  # Hide actual model names

# WebSearch with multiple providers
webSearch:
  searchProvider: "serper"
  scraperType: "firecrawl"  
  rerankProvider: "jina"    # Result quality improvement
```

### Docker Services (`docker-compose.yml`)
- **LibreChat**: Main app container with volume mounts for uploads/logs
- **MongoDB**: NoAuth development setup with persistent data
- **MeiliSearch**: Full-text search with master key authentication
- **VectorDB**: PostgreSQL with pgvector extension for RAG
- **RAG API**: Separate container for document processing

## Code Patterns & Conventions

### University Route Structure (`api/routes/university/`)
All university routes use unified authentication:
```javascript
const { requireAuth } = require('~/server/middleware/unifiedAuth');
const requireJwtAuth = requireAuth();
const { checkAdminOrHigher } = require('~/server/middleware/roles/university');

router.use(requireJwtAuth);
router.use(checkAdminOrHigher);  // Role-based access control
```

### Frontend University Components (`client/src/components/university/`)
- **BudgetsView.tsx**: Real-time spending dashboard with WebSocket updates
- **DepartmentsView.tsx**: Department CRUD with auto-enrollment settings
- **UsersView.tsx**: User management with department assignment
- Custom hooks in `client/src/hooks/` for university data fetching

### Error Handling Patterns
- **Backend**: Comprehensive error logging in `api/logs/` with rotation
- **Transactions**: Graceful fallback when MongoDB lacks replica set
- **WebSocket**: Connection resilience for budget monitoring
- **Frontend**: Toast notifications with proper error boundaries

## Model & Endpoint Configuration

### Multi-Model Support (`librechat.yaml`)
- **OpenAI**: GPT-4.5, GPT-5 nano with cost optimization (90% cache discount)
- **Custom Endpoints**: OpenAI-compatible API integration without proxies
- **WebSearch Models**: Dedicated model assignment for search processing
- **University Quotas**: Model-tier restrictions (premium vs cost-optimized)

### Tool Integration
- **WebSearch**: 3-provider setup (search + scrape + rerank) in `api/app/clients/tools/`
- **Code Interpreter**: Multi-language sandbox execution
- **File Upload**: Direct conversation attachment with university storage quotas
- **Agents System**: MCP server integration for extensible tooling

## Critical Debugging Areas

### Authentication Issues
1. **JWT Validation**: Check `api/strategies/jwtStrategy.js` for refresh token handling
2. **University Roles**: Verify role hierarchy in middleware logs
3. **Session Persistence**: Confirm JWT_REFRESH_SECRET matches database tokens

### University System Issues  
1. **Department Sync**: Check cron job status in `departmentSync.js` logs
2. **Budget Tracking**: Validate spending calculations in `UniversityUsage` model
3. **WebSocket Connection**: Monitor real-time updates in browser dev tools

### Performance Considerations
- **Database Indexes**: University models have comprehensive indexing for department queries
- **Caching**: Budget calculations cached with 15-minute TTL
- **WebSocket Scaling**: Budget monitors designed for horizontal scaling

### Testing & Quality Assurance

#### End-to-End Testing (Playwright)
```bash
# Core E2E testing
npm run e2e                    # Full test suite
npm run e2e:headed            # Run with browser UI
npm run e2e:debug             # Interactive debugging mode
npm run e2e:codegen           # Generate test code interactively
npm run e2e:a11y              # Accessibility testing

# Test reporting
npm run e2e:report            # View test results
npm run e2e:update            # Update visual snapshots
```

#### Unit Testing
```bash
# Frontend testing
npm run test:client           # React component tests
bun run b:test:client         # Faster Bun-based testing

# Backend testing  
npm run test:api              # API endpoint tests
bun run b:test:api            # Faster backend tests
```

#### Linting & Formatting
```bash
npm run lint                  # ESLint validation
npm run lint:fix             # Auto-fix linting issues
npm run format               # Prettier code formatting
```

## Common Integration Tasks

### Adding New University Features
1. **Model**: Create in `api/models/university/` with proper validation
2. **Routes**: Add to `api/routes/university/` with role-based middleware
3. **Controller**: Implement in `api/server/controllers/university/`
4. **Frontend**: Create component in `client/src/components/university/`
5. **Integration**: Update `api/server/routes/university/index.js`

### WebSearch Enhancement
- **Tools Config**: Modify `api/app/clients/tools/util/handleTools.js`
- **Search Service**: Update `api/server/services/Tools/search.js`
- **Frontend Display**: Customize `client/src/components/Web/Sources.tsx`

### Model Integration
- **Backend**: Add endpoint to `librechat.yaml` with pricing/limits
- **University Integration**: Update `MODEL_PRICING` in `api/models/university/index.js`
- **Frontend**: Add model to relevant dropdowns and presets

## Authentication & JWT System (Critical Architecture)

### JWT Strategy Architecture
LibreChat uses a **dual-strategy JWT system** with refresh tokens and session management:

#### Core JWT Strategies (`api/strategies/`)
- **`jwtStrategy.js`**: Primary JWT authentication using HS512/HS256 algorithms
- **`universityJwtStrategy.js`**: University-specific JWT with enhanced role validation
- **`openIdJwtStrategy.js`**: OpenID Connect integration with JWKS validation
- **`localStrategy.js`**: Email/password authentication with comprehensive validation

#### JWT Token Flow
```javascript
// Token Generation (api/server/services/AuthService.js)
const token = jwt.sign(payload, JWT_SECRET, {
  algorithm: 'HS512',
  expiresIn: '7d',
  issuer: 'librechat',
  audience: 'librechat-users'
});

// Dual Token System
setAuthTokens() -> {
  accessToken: '7d expiry',
  refreshToken: '30d expiry'
}
```

#### Authentication Middleware Hierarchy
```javascript
// Unified Auth System (api/server/middleware/)
requireJwtAuth() // Basic JWT validation
├── requireAuth() // University system wrapper
├── optionalJwtAuth() // Non-blocking authentication
├── requireLocalAuth() // Email/password validation
└── checkAdminOrHigher() // Role-based access control
```

### Middleware Request Flow
1. **Security Headers**: CORS, CSP, rate limiting
2. **Cookie Parsing**: Extract refresh tokens and provider info
3. **JWT Validation**: Verify access token via Passport strategies
4. **User Lookup**: Database query with role enhancement
5. **University Role Check**: Hierarchical permission validation
6. **Request Processing**: Route-specific business logic

### University Admin Panel Architecture

#### Frontend-Backend Connection Flow
```
Admin Dashboard (React)
├── useUniversityAuth() hook
├── API calls to /api/university/admin/*
├── Real-time WebSocket updates
└── Role-based component rendering

Backend Controllers (Express)
├── api/server/controllers/university/index.js
├── Role middleware validation
├── Database operations (MongoDB)
└── WebSocket broadcast updates
```

#### Admin Panel Components (`client/src/components/university/`)
- **`AdminDashboard.tsx`**: Main dashboard with tier-based features
- **`BudgetsView.tsx`**: Real-time spending tracking with WebSocket
- **`DepartmentsView.tsx`**: Department CRUD with auto-enrollment
- **`UsersView.tsx`**: User management with quota controls

#### Database Integration Pattern
```javascript
// Controllers use this pattern (api/server/controllers/university/)
const getData = async (req, res) => {
  try {
    // Role validation happens in middleware
    const { page, limit, search } = req.query;
    
    // MongoDB aggregation with university models
    const results = await UniversityBudget.aggregate([
      { $match: { /* filters */ } },
      { $lookup: { /* join users/departments */ } },
      { $group: { /* analytics */ } }
    ]);
    
    // Real-time WebSocket updates
    io.emit('budgetUpdate', results);
    
    res.json({ success: true, data: results });
  } catch (error) {
    logger.error('Controller error:', error);
    res.status(500).json({ error: error.message });
  }
};
```

### Authentication Debugging Patterns

#### JWT Token Issues
1. **Check token format**: Bearer token in Authorization header
2. **Verify algorithm**: HS512 (preferred) or HS256 (legacy)
3. **Validate payload**: `id` vs `userId` vs `sub` field compatibility
4. **Session matching**: Refresh token must match database session

#### University Role Validation
```javascript
// Debug role hierarchy (api/server/middleware/roles/university.js)
const ROLE_HIERARCHY = {
  SUPER_ADMIN: 100,
  ADMIN: 90,
  UNIVERSITY_ADMIN: 80, // Special university admin flag
  DEPARTMENT_ADMIN: 70,
  FACULTY: 50,
  STUDENT: 40,
  USER: 10
};
```

#### Common Authentication Failures
- **"Invalid signature"**: JWT_SECRET mismatch between services
- **"Token expired"**: Refresh token mechanism not working
- **"Insufficient permissions"**: Role hierarchy misconfiguration
- **"User not found"**: Database query with wrong user ID format

### Security Considerations
- **CORS Configuration**: Strict origin validation for production
- **Cookie Security**: httpOnly, secure, sameSite attributes
- **Session Management**: Redis-backed session store for scalability
- **Rate Limiting**: Per-endpoint and per-user request throttling
- **University Data Isolation**: Department-based data segregation

### Critical Configuration Files
- **`.env`**: JWT secrets, database URLs, OAuth credentials
- **`api/server/index.js`**: Middleware order and Passport initialization
- **`librechat.yaml`**: Model access and university feature toggles

## Frontend Architecture & Component Ecosystem

### Core Application Structure
LibreChat uses a **React + TypeScript + Vite** frontend with sophisticated routing and component organization:

#### Route Architecture (`client/src/routes/`)
```typescript
// Main route structure
/c/new - Chat interface (core application)
/d/university/* - University admin panel (role-restricted)
/d/prompts/* - Prompt management
/auth/* - Authentication flows

// University admin routes (ADMIN/SUPER_ADMIN only)
/d/university/overview - Dashboard analytics
/d/university/users - User management  
/d/university/departments - Department CRUD
/d/university/budgets - Budget tracking
/d/university/analytics - Advanced analytics
/d/university/compliance - Compliance reporting
```

#### Component Architecture Overview
```
client/src/components/
├── Chat/ - Core chat functionality (INDEPENDENT)
├── Nav/ - Sidebar navigation (INDEPENDENT) 
├── university/ - Admin panel components (CONNECTED TO ADMIN)
├── Auth/ - Authentication flows (INDEPENDENT)
├── Conversations/ - Chat history (INDEPENDENT)
├── ui/ - Shared UI components (USED EVERYWHERE)
├── Endpoints/ - Model/provider management (INDEPENDENT)
└── [Other core features] - (INDEPENDENT FROM ADMIN)
```

### What IS Connected to University Admin Panel

#### University-Specific Components (`client/src/components/university/`)
- **`UniversityView.tsx`**: Main admin layout with role validation
- **`UniversitySidePanel.tsx`**: Navigation with tier-based feature filtering
- **`OverviewView.tsx`**: Dashboard with real-time metrics
- **`UsersView.tsx`**: User management with quota controls
- **`BudgetsView.tsx`**: Department budget tracking with API analytics
- **`DepartmentsView.tsx`**: Department CRUD operations
- **`ComplianceView.tsx`**: Security and compliance monitoring
- **`AnalyticsView.tsx`**: Advanced reporting (enterprise tier)

#### Admin-Connected Authentication
- **`useUniversityAuth()`**: Admin-specific authentication hook
- **Role-based routing**: Automatic redirection for insufficient permissions
- **JWT validation**: University admin token verification

#### Admin-Connected Backend Services
```typescript
// API endpoints exclusively for admin panel
/api/university/admin/* - All admin operations
/api/university/budget/* - Budget management
/api/university/departments/* - Department operations
/api/university/analytics/* - Analytics data
```

### What is NOT Connected to University Admin Panel

#### Core Chat System (Completely Independent)
- **`Chat/ChatView.tsx`**: Main chat interface
- **`Chat/Landing.tsx`**: Welcome screen with conversation starters
- **`Chat/Header.tsx`**: Chat toolbar with model selection
- **`Chat/Input/`**: Message input and file handling
- **`Chat/Messages/`**: Message display and formatting
- **`Conversations/`**: Chat history and conversation management

#### Navigation & Sidebar (Independent)
- **`Nav/Nav.tsx`**: Left sidebar with chat history
- **`Nav/NewChat.tsx`**: New chat creation
- **`Nav/SearchBar.tsx`**: Conversation search
- **`Nav/Settings/`**: User preferences (not admin settings)

#### Core Authentication (Separate from Admin)
- **`Auth/Login.tsx`**: Standard user login
- **`Auth/Registration.tsx`**: User signup
- **`Auth/OAuthSuccess.tsx`**: Social login handling
- **Standard JWT flows**: Regular user authentication

#### Model & Endpoint Management (Independent)
- **`Endpoints/`**: Model provider configuration
- **Model selection**: OpenAI, Anthropic, etc. configuration
- **Tool integration**: WebSearch, Code Interpreter, file upload

#### User-Facing Features (Independent)
- **`Prompts/`**: User prompt library
- **`Bookmarks/`**: Message bookmarking
- **`Files/`**: File upload and management
- **`Agents/`**: Agent marketplace
- **`Share/`**: Conversation sharing

### Component Communication Patterns

#### Admin Panel Internal Communication
```typescript
// University components use specialized contexts
UniversityAuthWrapper -> useUniversityAuth()
├── Role validation and admin access
├── Real-time WebSocket connections
└── University-specific API calls

// Tier-based feature gating
getCurrentTier() -> Filter components by pricing tier
hasFeature() -> Enable/disable features based on subscription
```

#### Core Chat System Communication
```typescript  
// Chat components use general contexts
ChatContext -> useChatContext()
├── Conversation state management
├── Message handling
└── Standard LibreChat functionality

// Independent of university system
No admin role checks
No budget constraints
No department assignments
```

### Key Frontend Integration Points

#### Authentication Bridge
- **Standard users**: Use regular JWT without admin features
- **Admin users**: Additional university role validation + admin panel access
- **Role middleware**: Frontend checks match backend role hierarchy

#### State Management Separation
```typescript
// University-specific state (Zustand/Context)
useUniversityAuth() - Admin authentication
useUniversityData() - Admin panel data

// Core LibreChat state (Recoil)
store.conversationByIndex() - Chat conversations  
store.messagesTree() - Message threads
store.presets() - User presets
```

#### URL Structure Separation
- **`/c/*`** - Core chat application (all users)
- **`/d/university/*`** - Admin panel (role-restricted)
- **`/d/prompts/*`** - User prompt management (all users)

### Development Workflow Implications

#### When Working on Admin Features
- Components in `client/src/components/university/`
- API endpoints in `api/routes/university/`
- Role validation required
- Budget/quota considerations

#### When Working on Core Features  
- Components in `client/src/components/{Chat,Nav,Auth}/`
- Standard LibreChat API endpoints
- No role restrictions (beyond basic auth)
- No university-specific concerns

#### Shared UI Components
- `client/src/components/ui/` - Used by both systems
- No university-specific logic
- Standard design system components

Remember: This codebase emphasizes university management, multi-department budget tracking, and enterprise authentication. Always consider university role implications and budget constraints when making changes.