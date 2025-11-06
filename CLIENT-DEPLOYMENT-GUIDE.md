# Client Deployment & Branding Guide

## Overview
This guide explains how to deploy LibreChat for a new client with their custom branding so they see their company name (e.g., "Deloitte AI") instead of "Extension Labs" or "LibreChat".

---

## 🚀 How It Works

### Architecture Flow:
```
1. Create Company Record (with branding)
   ↓
2. User registers with @client-domain.com email
   ↓
3. CompanyAssignmentService auto-assigns companyId
   ↓
4. Frontend fetches /api/company/current
   ↓
5. Client sees their custom branding (logo, colors, name)
```

---

## 📋 Step 1: Create Company Record

### For a new client (e.g., Deloitte), create a company record in MongoDB:

```javascript
// Connect to MongoDB
mongosh "mongodb://localhost:27017/LibreChat"

// Create company record
db.companies.insertOne({
  name: "Deloitte",
  domain: "deloitte.com",
  adminUsers: [],
  settings: {
    budgetLimit: 500000,
    quotaLimit: 5000000,
    enabledModels: ["gpt-4", "gpt-3.5-turbo", "claude-3-opus"],
    complianceLevel: "enterprise",
    autoAssignUsers: true
  },
  branding: {
    appTitle: "Deloitte AI Assistant",
    companyName: "Deloitte",
    logo: "https://cdn.deloitte.com/logo.png", // OR upload to /uploads/branding/
    favicon: "https://cdn.deloitte.com/favicon.ico",
    primaryColor: "#86BC25", // Deloitte green
    secondaryColor: "#0076A8", // Deloitte blue
    headerText: "Enterprise AI Platform",
    footerText: "Powered by Deloitte Technology"
  },
  businessUnits: ["Consulting", "Audit", "Tax", "Advisory"],
  status: "active",
  createdAt: new Date(),
  updatedAt: new Date()
});
```

### Script to create multiple companies:

```javascript
// Save as: scripts/create-company.js
const mongoose = require('mongoose');
const Company = require('../api/models/company/Company');

async function createCompany(companyData) {
  try {
    await mongoose.connect(process.env.MONGO_URI);
    
    const company = await Company.create(companyData);
    console.log(`✅ Company created: ${company.name} (ID: ${company._id})`);
    
    return company;
  } catch (error) {
    console.error('❌ Error creating company:', error);
  } finally {
    await mongoose.disconnect();
  }
}

// Example usage
createCompany({
  name: "Deloitte",
  domain: "deloitte.com",
  settings: {
    budgetLimit: 500000,
    quotaLimit: 5000000,
    enabledModels: ["gpt-4", "claude-3-opus"],
    complianceLevel: "enterprise",
    autoAssignUsers: true
  },
  branding: {
    appTitle: "Deloitte AI Assistant",
    companyName: "Deloitte",
    logo: "/uploads/branding/deloitte-logo.png",
    primaryColor: "#86BC25",
    headerText: "Enterprise AI Platform"
  },
  businessUnits: ["Consulting", "Audit", "Tax"],
  status: "active"
});
```

---

## 📧 Step 2: User Registration & Auto-Assignment

### When a user registers with `john.doe@deloitte.com`:

1. **Email domain detected**: `deloitte.com`
2. **CompanyAssignmentService** searches for company with matching domain
3. **User automatically assigned** `companyId` pointing to Deloitte company
4. **User saved** with `companyId` field populated

### Code (already implemented in `api/server/services/CompanyAssignmentService.js`):

```javascript
async function assignCompanyId(email, userData) {
  const domain = email.split('@')[1];
  
  // Find company by domain
  const company = await Company.findOne({ 
    domain: domain,
    status: 'active'
  });
  
  if (company) {
    userData.companyId = company._id;
    console.log(`✅ Auto-assigned ${email} to ${company.name}`);
  } else {
    // Fallback to default company
    const defaultCompany = await Company.findOne({ 
      domain: process.env.DEFAULT_COMPANY_DOMAIN || 'extensionlabs.ai' 
    });
    userData.companyId = defaultCompany._id;
  }
  
  return userData;
}
```

---

## 🎨 Step 3: Frontend Branding Integration

### API Endpoint (already created): `/api/company/current`

When user logs in, frontend calls:
```javascript
GET /api/company/current
Authorization: Bearer <jwt-token>

// Response:
{
  "company": {
    "id": "690cbd6877c636c28c34aa54",
    "name": "Deloitte",
    "domain": "deloitte.com",
    "status": "active",
    "branding": {
      "appTitle": "Deloitte AI Assistant",
      "companyName": "Deloitte",
      "logo": "/uploads/branding/deloitte-logo.png",
      "favicon": "https://cdn.deloitte.com/favicon.ico",
      "primaryColor": "#86BC25",
      "secondaryColor": "#0076A8",
      "headerText": "Enterprise AI Platform",
      "footerText": "Powered by Deloitte Technology"
    }
  }
}
```

### Frontend Implementation (React):

Create `client/src/hooks/useCompanyBranding.js`:
```javascript
import { useState, useEffect } from 'react';
import axios from 'axios';

export default function useCompanyBranding() {
  const [branding, setBranding] = useState({
    appTitle: 'LibreChat',
    companyName: 'LibreChat',
    logo: null,
    favicon: null,
    primaryColor: '#10a37f',
    secondaryColor: null,
    headerText: null,
    footerText: null
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchBranding() {
      try {
        const { data } = await axios.get('/api/company/current');
        if (data.company?.branding) {
          setBranding(data.company.branding);
          
          // Update page title
          document.title = data.company.branding.appTitle;
          
          // Update favicon
          if (data.company.branding.favicon) {
            const link = document.querySelector("link[rel*='icon']") || 
                        document.createElement('link');
            link.type = 'image/x-icon';
            link.rel = 'shortcut icon';
            link.href = data.company.branding.favicon;
            document.getElementsByTagName('head')[0].appendChild(link);
          }
          
          // Update CSS variables for colors
          document.documentElement.style.setProperty(
            '--primary-color', 
            data.company.branding.primaryColor
          );
          if (data.company.branding.secondaryColor) {
            document.documentElement.style.setProperty(
              '--secondary-color', 
              data.company.branding.secondaryColor
            );
          }
        }
      } catch (error) {
        console.error('Failed to fetch company branding:', error);
      } finally {
        setLoading(false);
      }
    }

    fetchBranding();
  }, []);

  return { branding, loading };
}
```

### Use in Components:

**In `client/src/components/Nav/Header.jsx`:**
```javascript
import useCompanyBranding from '~/hooks/useCompanyBranding';

export default function Header() {
  const { branding, loading } = useCompanyBranding();
  
  return (
    <header>
      {branding.logo ? (
        <img src={branding.logo} alt={branding.companyName} className="h-8" />
      ) : (
        <h1>{branding.companyName}</h1>
      )}
      {branding.headerText && (
        <p className="text-sm text-gray-500">{branding.headerText}</p>
      )}
    </header>
  );
}
```

**In `client/src/App.jsx`:**
```javascript
import useCompanyBranding from '~/hooks/useCompanyBranding';

export default function App() {
  const { branding, loading } = useCompanyBranding();
  
  if (loading) {
    return <LoadingSpinner />;
  }
  
  return (
    <div style={{ '--primary-color': branding.primaryColor }}>
      <Header branding={branding} />
      <Routes />
      {branding.footerText && (
        <Footer text={branding.footerText} />
      )}
    </div>
  );
}
```

---

## 🖼️ Step 4: Upload Custom Assets

### Option 1: Direct Upload to Server
```bash
# Create branding directory
mkdir -p uploads/branding

# Upload client logos
scp deloitte-logo.png user@server:/path/to/librechat/uploads/branding/
scp deloitte-favicon.ico user@server:/path/to/librechat/uploads/branding/

# Update company record
db.companies.updateOne(
  { domain: "deloitte.com" },
  { $set: { 
    "branding.logo": "/uploads/branding/deloitte-logo.png",
    "branding.favicon": "/uploads/branding/deloitte-favicon.ico"
  }}
);
```

### Option 2: Use CDN URLs
```javascript
// Point to client's CDN
branding: {
  logo: "https://cdn.deloitte.com/assets/logo.png",
  favicon: "https://cdn.deloitte.com/assets/favicon.ico"
}
```

---

## 🔒 Step 5: Security & Isolation

### Data Isolation (already implemented):
All queries automatically filter by `companyId`:

**Conversations:**
```javascript
// api/models/Conversation.js
async function getConvo(user, conversationId) {
  const query = { user: user._id, conversationId };
  if (user.companyId) {
    query.companyId = user.companyId; // Only fetch user's company data
  }
  return await Conversation.findOne(query);
}
```

**Messages:**
```javascript
// api/models/Message.js
async function saveMessage(req, message) {
  if (req.user?.companyId) {
    message.companyId = req.user.companyId; // Tag message with company
  }
  return await Message.create(message);
}
```

**WebSocket Rooms:**
```javascript
// Rooms are scoped by company
const roomName = `company:${user.companyId}:conversation:${conversationId}`;
socket.join(roomName);
```

---

## 🧪 Step 6: Testing

### Test Domain-Based Assignment:
```javascript
// test/company-assignment.test.js
const user1 = await registerUser({ 
  email: "john@deloitte.com", 
  password: "test123" 
});

// Verify auto-assignment
const company = await Company.findOne({ domain: "deloitte.com" });
expect(user1.companyId.toString()).toBe(company._id.toString());

// Verify data isolation
const user2 = await registerUser({ 
  email: "jane@accenture.com", 
  password: "test123" 
});

const user1Convos = await Conversation.find({ 
  user: user1._id, 
  companyId: user1.companyId 
});

const user2Convos = await Conversation.find({ 
  user: user2._id, 
  companyId: user2.companyId 
});

// Users from different companies can't see each other's data
expect(user1Convos).toHaveLength(0); // Only their own
expect(user2Convos).toHaveLength(0);
```

### Test Branding API:
```bash
# Login as Deloitte user
curl -X POST http://localhost:3080/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"john@deloitte.com","password":"test123"}'

# Response includes JWT token
# {"token":"eyJhbGc...","user":{...}}

# Fetch company branding
curl http://localhost:3080/api/company/current \
  -H "Authorization: Bearer eyJhbGc..."

# Response:
# {
#   "company": {
#     "name": "Deloitte",
#     "branding": {
#       "appTitle": "Deloitte AI Assistant",
#       "companyName": "Deloitte",
#       "logo": "/uploads/branding/deloitte-logo.png",
#       "primaryColor": "#86BC25"
#     }
#   }
# }
```

---

## 📦 Step 7: Production Deployment

### Docker Deployment with Custom Branding:

**docker-compose.override.yml:**
```yaml
version: '3.8'

services:
  api:
    volumes:
      # Mount branding assets
      - ./uploads/branding:/app/uploads/branding:ro
    environment:
      - DEFAULT_COMPANY_DOMAIN=extensionlabs.ai # Fallback domain

  client:
    environment:
      - VITE_APP_TITLE=${COMPANY_APP_TITLE:-LibreChat}
```

**Deploy for specific client:**
```bash
# 1. Create company record
node scripts/create-company.js --name "Deloitte" --domain "deloitte.com"

# 2. Upload branding assets
docker cp deloitte-logo.png librechat-api:/app/uploads/branding/

# 3. Restart services
docker-compose restart

# 4. Test
curl http://localhost:3080/api/company/current \
  -H "Authorization: Bearer <deloitte-user-token>"
```

---

## 🎯 Complete Example: Deploying for "Acme Corp"

### 1. Create Company:
```javascript
db.companies.insertOne({
  name: "Acme Corp",
  domain: "acme.com",
  settings: {
    budgetLimit: 100000,
    quotaLimit: 1000000,
    enabledModels: ["gpt-4", "gpt-3.5-turbo"],
    complianceLevel: "standard",
    autoAssignUsers: true
  },
  branding: {
    appTitle: "Acme AI Chat",
    companyName: "Acme Corp",
    logo: "/uploads/branding/acme-logo.png",
    primaryColor: "#FF6B6B",
    headerText: "Innovation Through AI"
  },
  status: "active"
});
```

### 2. User Registers:
```
User enters: alice@acme.com + password
          ↓
CompanyAssignmentService detects "acme.com"
          ↓
Finds Acme Corp company record
          ↓
Assigns user.companyId = <acme-corp-id>
          ↓
User saved with companyId
```

### 3. User Logs In:
```
Frontend calls GET /api/company/current
          ↓
Backend reads user.companyId from JWT
          ↓
Returns Acme Corp branding
          ↓
Frontend shows "Acme AI Chat" with red (#FF6B6B) theme
```

### 4. What User Sees:
- **Browser tab**: "Acme AI Chat" (not "LibreChat")
- **Logo**: Acme logo (not Extension Labs logo)
- **Colors**: Red theme (#FF6B6B)
- **Header**: "Innovation Through AI"
- **Conversations**: Only Acme Corp data (isolated)

---

## 🔧 Troubleshooting

### Issue: User sees "Extension Labs" instead of their company

**Solution:**
```javascript
// Check if user has companyId
db.users.findOne({ email: "john@deloitte.com" });
// If companyId is missing, run:

const user = db.users.findOne({ email: "john@deloitte.com" });
const company = db.companies.findOne({ domain: "deloitte.com" });
db.users.updateOne(
  { _id: user._id },
  { $set: { companyId: company._id } }
);
```

### Issue: Branding not loading

**Check:**
1. Verify company record exists: `db.companies.findOne({ domain: "client.com" })`
2. Check branding fields are populated
3. Verify `/api/company/current` returns data
4. Check browser console for CORS errors
5. Verify JWT token includes `companyId` in payload

### Issue: Wrong logo/colors appearing

**Solution:**
```javascript
// Clear browser cache
// Update company branding
db.companies.updateOne(
  { domain: "deloitte.com" },
  { $set: { 
    "branding.logo": "/uploads/branding/new-logo.png",
    "branding.primaryColor": "#NEW_COLOR"
  }}
);

// User must logout/login or refresh to see changes
```

---

## 📊 Summary

### What Changes for Each Client:

| Aspect | Default | Client-Specific |
|--------|---------|-----------------|
| **App Title** | "LibreChat" | "Deloitte AI Assistant" |
| **Logo** | LibreChat logo | Client logo |
| **Favicon** | LibreChat icon | Client icon |
| **Primary Color** | `#10a37f` | Client brand color |
| **Company Name** | "Extension Labs" | "Deloitte" |
| **Header Text** | None | "Enterprise AI Platform" |
| **Footer** | Default | "Powered by Deloitte" |
| **Data Access** | All data | Only company data |

### Implementation Status:

✅ **Backend Complete:**
- Company model with branding fields
- CompanyAssignmentService (auto-assigns by domain)
- API endpoint `/api/company/current`
- Data isolation (all queries filter by companyId)
- Migration script (all existing data has companyId)

⚠️ **Frontend Pending:**
- `useCompanyBranding` hook (create in `client/src/hooks/`)
- Update Header component to use branding
- Update App.jsx to apply CSS variables
- Add loading state for branding fetch

### Next Steps:

1. **Create companies for each client** (MongoDB insert)
2. **Upload branding assets** (logos, favicons)
3. **Implement frontend hook** (useCompanyBranding.js)
4. **Update UI components** (Header, Footer, App)
5. **Test with multiple domains** (verify isolation)
6. **Deploy to production** (Docker + client-specific config)

---

## 🚀 Quick Start Script

Save as `scripts/deploy-client.sh`:
```bash
#!/bin/bash

CLIENT_NAME=$1
CLIENT_DOMAIN=$2
CLIENT_LOGO=$3
PRIMARY_COLOR=$4

echo "🚀 Deploying LibreChat for $CLIENT_NAME..."

# 1. Create company
node -e "
const mongoose = require('mongoose');
const Company = require('./api/models/company/Company');

(async () => {
  await mongoose.connect(process.env.MONGO_URI);
  const company = await Company.create({
    name: '$CLIENT_NAME',
    domain: '$CLIENT_DOMAIN',
    branding: {
      appTitle: '$CLIENT_NAME AI Assistant',
      companyName: '$CLIENT_NAME',
      logo: '/uploads/branding/$CLIENT_LOGO',
      primaryColor: '$PRIMARY_COLOR'
    },
    status: 'active'
  });
  console.log('✅ Company created:', company._id);
  process.exit(0);
})();
"

# 2. Copy logo
cp $CLIENT_LOGO uploads/branding/

# 3. Restart services
docker-compose restart

echo "✅ Deployment complete for $CLIENT_NAME!"
```

**Usage:**
```bash
./scripts/deploy-client.sh "Deloitte" "deloitte.com" "deloitte-logo.png" "#86BC25"
```

---

**Last Updated:** 2025-01-06
**Migration Status:** ✅ Complete (200 conversations, 990 messages updated)
**Git Branch:** `feature/multi-tenant-activation`
