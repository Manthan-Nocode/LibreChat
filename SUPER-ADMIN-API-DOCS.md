# Super Admin API Documentation

## Overview
Complete backend API for managing multi-tenant companies with auto-created support accounts. All endpoints require super admin authentication.

---

## Authentication

All endpoints require JWT authentication with super admin privileges.

### Headers:
```
Authorization: Bearer <jwt-token>
Content-Type: application/json
```

### Super Admin Check:
User must have `isSuperAdmin: true` field in their user record.

---

## API Endpoints

### 1. Create Company

**POST** `/api/admin/companies`

Creates a new company with automatic support account creation.

#### Request Body:
```json
{
  "name": "Deloitte",
  "domain": "deloitte.com",
  "supportEmail": "support@yourcompany.com",
  "branding": {
    "appTitle": "Deloitte AI Assistant",
    "companyName": "Deloitte",
    "logo": "/uploads/branding/deloitte-logo.png",
    "favicon": "/uploads/branding/deloitte-favicon.ico",
    "primaryColor": "#86BC25",
    "secondaryColor": "#0076A8",
    "headerText": "Enterprise AI Platform",
    "footerText": "Powered by Deloitte Technology"
  },
  "settings": {
    "budgetLimit": 500000,
    "quotaLimit": 5000000,
    "enabledModels": ["gpt-4", "gpt-3.5-turbo", "claude-3-opus"],
    "complianceLevel": "enterprise",
    "autoAssignUsers": true
  },
  "businessUnits": ["Consulting", "Audit", "Tax", "Advisory"],
  "status": "active"
}
```

#### Response (201 Created):
```json
{
  "message": "Company created successfully",
  "company": {
    "id": "690cbd6877c636c28c34aa54",
    "name": "Deloitte",
    "domain": "deloitte.com",
    "status": "active",
    "branding": {
      "appTitle": "Deloitte AI Assistant",
      "companyName": "Deloitte",
      "logo": "/uploads/branding/deloitte-logo.png",
      "favicon": "/uploads/branding/deloitte-favicon.ico",
      "primaryColor": "#86BC25",
      "secondaryColor": "#0076A8",
      "headerText": "Enterprise AI Platform",
      "footerText": "Powered by Deloitte Technology"
    },
    "settings": {
      "budgetLimit": 500000,
      "quotaLimit": 5000000,
      "enabledModels": ["gpt-4", "gpt-3.5-turbo", "claude-3-opus"],
      "complianceLevel": "enterprise",
      "autoAssignUsers": true
    },
    "businessUnits": ["Consulting", "Audit", "Tax", "Advisory"],
    "createdAt": "2025-11-06T10:30:00.000Z"
  },
  "supportAccount": {
    "email": "support@yourcompany.com",
    "password": "XmK9$pL2#vN8@qR5", // SAVE THIS! Won't be shown again
    "userId": "690cbd6877c636c28c34aa55",
    "note": "Save this password securely. It will not be shown again."
  }
}
```

#### Support Account Details:
- **Email**: support@yourcompany.com (or custom if provided)
- **Role**: admin
- **Flags**: 
  - `isSuperAdmin: true` - Can access all companies
  - `isSupportAccount: true` - Marked as support
  - `excludeFromBilling: true` - NOT charged for usage
- **CompanyId**: Assigned to the created company
- **Password**: Auto-generated 20-character secure password

#### Error Responses:

**400 Bad Request:**
```json
{
  "error": "Validation failed",
  "message": "Company name and domain are required"
}
```

**409 Conflict:**
```json
{
  "error": "Conflict",
  "message": "Company with domain deloitte.com already exists"
}
```

---

### 2. List All Companies

**GET** `/api/admin/companies`

Retrieves paginated list of all companies with user counts.

#### Query Parameters:
```
page: number (default: 1)
limit: number (default: 20, max: 100)
search: string (searches name and domain)
status: string (active | suspended | trial)
sortBy: string (createdAt | name | domain)
sortOrder: string (asc | desc, default: desc)
```

#### Example Request:
```
GET /api/admin/companies?page=1&limit=20&search=deloitte&status=active&sortBy=createdAt&sortOrder=desc
```

#### Response (200 OK):
```json
{
  "companies": [
    {
      "_id": "690cbd6877c636c28c34aa54",
      "name": "Deloitte",
      "domain": "deloitte.com",
      "status": "active",
      "branding": {
        "companyName": "Deloitte"
      },
      "settings": {
        "budgetLimit": 500000
      },
      "createdAt": "2025-11-06T10:30:00.000Z",
      "updatedAt": "2025-11-06T10:30:00.000Z",
      "userCount": 45
    },
    {
      "_id": "690cbd6877c636c28c34aa56",
      "name": "Accenture",
      "domain": "accenture.com",
      "status": "trial",
      "branding": {
        "companyName": "Accenture"
      },
      "settings": {
        "budgetLimit": 100000
      },
      "createdAt": "2025-11-05T08:20:00.000Z",
      "updatedAt": "2025-11-05T08:20:00.000Z",
      "userCount": 12
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 2,
    "totalPages": 1
  }
}
```

---

### 3. Get Company Details

**GET** `/api/admin/companies/:id`

Retrieves detailed information about a specific company including statistics.

#### Example Request:
```
GET /api/admin/companies/690cbd6877c636c28c34aa54
```

#### Response (200 OK):
```json
{
  "company": {
    "_id": "690cbd6877c636c28c34aa54",
    "name": "Deloitte",
    "domain": "deloitte.com",
    "adminUsers": [
      {
        "_id": "690cbd6877c636c28c34aa55",
        "name": "Support Admin",
        "email": "support@yourcompany.com",
        "role": "admin"
      }
    ],
    "settings": {
      "budgetLimit": 500000,
      "quotaLimit": 5000000,
      "enabledModels": ["gpt-4", "gpt-3.5-turbo", "claude-3-opus"],
      "complianceLevel": "enterprise",
      "autoAssignUsers": true
    },
    "branding": {
      "appTitle": "Deloitte AI Assistant",
      "companyName": "Deloitte",
      "logo": "/uploads/branding/deloitte-logo.png",
      "favicon": "/uploads/branding/deloitte-favicon.ico",
      "primaryColor": "#86BC25",
      "secondaryColor": "#0076A8",
      "headerText": "Enterprise AI Platform",
      "footerText": "Powered by Deloitte Technology"
    },
    "businessUnits": ["Consulting", "Audit", "Tax", "Advisory"],
    "status": "active",
    "createdAt": "2025-11-06T10:30:00.000Z",
    "updatedAt": "2025-11-06T10:30:00.000Z",
    "stats": {
      "totalUsers": 45,
      "activeUsers": 32,
      "supportAccounts": 1
    },
    "supportAccounts": [
      {
        "_id": "690cbd6877c636c28c34aa55",
        "email": "support@yourcompany.com",
        "name": "Support Admin"
      }
    ]
  }
}
```

**404 Not Found:**
```json
{
  "error": "Not found",
  "message": "Company not found"
}
```

---

### 4. Update Company

**PUT** `/api/admin/companies/:id`

Updates company details. All fields are optional (partial update supported).

#### Request Body:
```json
{
  "name": "Deloitte Updated",
  "domain": "deloitte.com",
  "branding": {
    "primaryColor": "#NEW_COLOR"
  },
  "settings": {
    "budgetLimit": 750000
  },
  "businessUnits": ["Consulting", "Audit", "Tax", "Advisory", "Risk"],
  "status": "active"
}
```

#### Response (200 OK):
```json
{
  "message": "Company updated successfully",
  "company": {
    "id": "690cbd6877c636c28c34aa54",
    "name": "Deloitte Updated",
    "domain": "deloitte.com",
    "status": "active",
    "branding": {
      "appTitle": "Deloitte AI Assistant",
      "companyName": "Deloitte",
      "logo": "/uploads/branding/deloitte-logo.png",
      "primaryColor": "#NEW_COLOR"
    },
    "settings": {
      "budgetLimit": 750000,
      "quotaLimit": 5000000
    },
    "businessUnits": ["Consulting", "Audit", "Tax", "Advisory", "Risk"],
    "updatedAt": "2025-11-06T11:45:00.000Z"
  }
}
```

**409 Conflict (if domain already exists):**
```json
{
  "error": "Conflict",
  "message": "Domain deloitte.com is already in use by another company"
}
```

---

### 5. Delete Company

**DELETE** `/api/admin/companies/:id`

Soft deletes a company (sets status to 'suspended'). Use `?hardDelete=true` for permanent deletion.

#### Soft Delete (Default):
```
DELETE /api/admin/companies/690cbd6877c636c28c34aa54
```

#### Response (200 OK):
```json
{
  "message": "Company suspended successfully",
  "company": {
    "id": "690cbd6877c636c28c34aa54",
    "name": "Deloitte",
    "status": "suspended"
  }
}
```

#### Hard Delete (Permanent):
```
DELETE /api/admin/companies/690cbd6877c636c28c34aa54?hardDelete=true
```

#### Response (200 OK):
```json
{
  "message": "Company permanently deleted",
  "companyId": "690cbd6877c636c28c34aa54"
}
```

---

### 6. Create Additional Support Account

**POST** `/api/admin/companies/:id/support-account`

Creates an additional support account for a company.

#### Request Body:
```json
{
  "email": "support2@yourcompany.com"
}
```

#### Response (201 Created):
```json
{
  "message": "Support account created successfully",
  "supportAccount": {
    "email": "support2@yourcompany.com",
    "password": "Pq7#mL9@nK3$rT8",
    "userId": "690cbd6877c636c28c34aa99",
    "note": "Save this password securely. It will not be shown again."
  }
}
```

**409 Conflict (if email exists):**
```json
{
  "error": "Conflict",
  "message": "User with this email already exists"
}
```

---

### 7. Get Current Company (Client-Facing)

**GET** `/api/company/current`

Returns the logged-in user's company branding. Used by frontend to display company-specific UI.

#### Request:
```
GET /api/company/current
Authorization: Bearer <user-jwt-token>
```

#### Response (200 OK):
```json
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
      "favicon": "/uploads/branding/deloitte-favicon.ico",
      "primaryColor": "#86BC25",
      "secondaryColor": "#0076A8",
      "headerText": "Enterprise AI Platform",
      "footerText": "Powered by Deloitte Technology"
    }
  }
}
```

**Response (200 OK - No Company):**
```json
{
  "company": null
}
```

---

## Frontend Integration Guide

### Step 1: Create React Hook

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
  const [error, setError] = useState(null);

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
      } catch (err) {
        console.error('Failed to fetch company branding:', err);
        setError(err);
      } finally {
        setLoading(false);
      }
    }

    fetchBranding();
  }, []);

  return { branding, loading, error };
}
```

### Step 2: Use in Components

#### In Header Component:
```javascript
import useCompanyBranding from '~/hooks/useCompanyBranding';

export default function Header() {
  const { branding, loading } = useCompanyBranding();
  
  if (loading) return <div>Loading...</div>;
  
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

#### In App Root:
```javascript
import useCompanyBranding from '~/hooks/useCompanyBranding';

export default function App() {
  const { branding, loading } = useCompanyBranding();
  
  if (loading) {
    return <LoadingSpinner />;
  }
  
  return (
    <div style={{ '--primary-color': branding.primaryColor }}>
      <Header />
      <Routes />
      {branding.footerText && (
        <Footer text={branding.footerText} />
      )}
    </div>
  );
}
```

---

## Environment Variables

Add to `.env`:

```bash
# Default support email for auto-created accounts
SUPPORT_EMAIL=support@yourcompany.com

# Default company for users without domain match
DEFAULT_COMPANY_ID=690cbd6877c636c28c34aa54

# MongoDB connection (already configured)
MONGO_URI=mongodb://localhost:27017/LibreChat
```

---

## Usage Flow

### Complete Flow for Adding New Client:

1. **Super Admin Creates Company:**
   ```bash
   curl -X POST http://localhost:3080/api/admin/companies \
     -H "Authorization: Bearer <super-admin-jwt>" \
     -H "Content-Type: application/json" \
     -d '{
       "name": "Acme Corp",
       "domain": "acme.com",
       "supportEmail": "support@yourcompany.com",
       "branding": {
         "appTitle": "Acme AI Chat",
         "primaryColor": "#FF6B6B"
       }
     }'
   ```

2. **Response Returns:**
   - Company ID
   - Support account credentials (SAVE THESE!)

3. **Upload Branding Assets:**
   ```bash
   # Upload logo
   scp acme-logo.png server:/app/uploads/branding/
   
   # Update company with logo path
   curl -X PUT http://localhost:3080/api/admin/companies/<company-id> \
     -H "Authorization: Bearer <super-admin-jwt>" \
     -H "Content-Type: application/json" \
     -d '{"branding": {"logo": "/uploads/branding/acme-logo.png"}}'
   ```

4. **User Registers:**
   - User goes to yourdomain.com/register
   - Enters email: john@acme.com
   - CompanyAssignmentService detects "acme.com" domain
   - Auto-assigns user to Acme Corp company
   - User gets companyId in their record

5. **User Logs In:**
   - Frontend calls GET /api/company/current
   - Returns Acme branding
   - UI displays "Acme AI Chat" with red theme
   - User sees only Acme company data

6. **You Can Login as Support:**
   - Use support@yourcompany.com + saved password
   - Login to ANY company to provide support
   - Check configurations, troubleshoot issues
   - Your usage is NOT charged (excludeFromBilling: true)

---

## Testing

### Test Company Creation:
```bash
# Login as super admin first
curl -X POST http://localhost:3080/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@yourcompany.com","password":"your-password"}'

# Save JWT token from response
TOKEN="<jwt-token-here>"

# Create test company
curl -X POST http://localhost:3080/api/admin/companies \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Test Corp",
    "domain": "test.com",
    "supportEmail": "support@yourcompany.com"
  }'
```

### Test Support Account Exclusion:
```bash
# Login as support account
curl -X POST http://localhost:3080/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"support@yourcompany.com","password":"<support-password>"}'

# Make API call (usage should NOT be tracked)
curl -X POST http://localhost:3080/api/ask/openai \
  -H "Authorization: Bearer <support-jwt>" \
  -H "Content-Type: application/json" \
  -d '{"messages":[{"role":"user","content":"test"}]}'

# Check database - no usage record should be created
mongosh "mongodb://localhost:27017/LibreChat"
> db.companyusages.find({ userId: ObjectId("<support-user-id>") }).count()
// Should return 0
```

---

## Security Notes

1. **Super Admin Access:**
   - Only users with `isSuperAdmin: true` can access `/api/admin/*` endpoints
   - Super admin flag must be set manually in database initially
   - First super admin created during setup

2. **Support Account Security:**
   - Passwords auto-generated (20 chars, high entropy)
   - Marked with `isSupportAccount: true`
   - Can access any company (for support purposes)
   - Usage NOT charged (excludeFromBilling: true)
   - Store passwords securely in password manager

3. **Data Isolation:**
   - All queries automatically filter by companyId
   - Users can only see their company's data
   - Support accounts can switch companies

4. **Password Storage:**
   - Plain password returned ONCE on creation
   - Never stored in plain text
   - Bcrypt hashed in database
   - If lost, must reset via password reset flow

---

## Error Handling

All endpoints return consistent error format:

```json
{
  "error": "Error Type",
  "message": "Human-readable error message",
  "details": "Additional error details (optional)"
}
```

### HTTP Status Codes:
- `200 OK` - Success
- `201 Created` - Resource created
- `400 Bad Request` - Validation error
- `401 Unauthorized` - Not authenticated
- `403 Forbidden` - Not authorized (not super admin)
- `404 Not Found` - Resource not found
- `409 Conflict` - Duplicate resource
- `500 Internal Server Error` - Server error

---

## Database Schema

### User Fields (Added):
```javascript
{
  isSuperAdmin: Boolean,        // Super admin flag
  isSupportAccount: Boolean,    // Support account flag
  excludeFromBilling: Boolean,  // Exclude from usage tracking
  companyId: ObjectId          // Company reference
}
```

### Company Model:
```javascript
{
  name: String,                 // Company name
  domain: String,               // Email domain (unique)
  adminUsers: [ObjectId],       // Admin user IDs
  settings: {
    budgetLimit: Number,
    quotaLimit: Number,
    enabledModels: [String],
    complianceLevel: String,
    autoAssignUsers: Boolean
  },
  branding: {
    appTitle: String,
    companyName: String,
    logo: String,
    favicon: String,
    primaryColor: String,
    secondaryColor: String,
    headerText: String,
    footerText: String
  },
  businessUnits: [String],
  status: String,              // active | suspended | trial
  createdAt: Date,
  updatedAt: Date
}
```

---

## Support

For issues or questions:
- Check logs in `logs/` directory
- Database queries in MongoDB: `db.companies.find()`
- User records: `db.users.find({ isSupportAccount: true })`

---

**Last Updated:** November 6, 2025  
**API Version:** 1.0  
**Backend Status:** ✅ Complete and ready for frontend integration
