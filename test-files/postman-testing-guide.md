# 🚀 Postman Testing Guide for LibreChat University System

## 📋 Overview
This comprehensive guide provides step-by-step instructions for testing the LibreChat University System API endpoints using Postman. Perfect for non-technical users!

## 🎯 What You'll Test
- ✅ Authentication (Login/Logout)
- ✅ University System Health
- ✅ Department Management (18 departments)
- ✅ Budget Management (43 active budgets)
- ✅ User Management (23 users)
- ✅ Admin Dashboard
- ✅ Real-time Analytics

## 🚀 Getting Started

### 1. Install Postman
1. Download Postman from [https://www.postman.com/downloads/](https://www.postman.com/downloads/)
2. Install and launch Postman
3. Create a free Postman account or skip to use without account

### 2. Set Up Environment Variables
1. Click "Environments" (eye icon) → "Add"
2. Name: `LibreChat University`
3. Add these variables:
   ```
   BASE_URL = http://localhost:3080
   EMAIL = manthantiwari@zohomail.in
   PASSWORD = Man@2023than
   AUTH_TOKEN = (will be set after login)
   DEPARTMENT_ID = (will be set after getting departments)
   BUDGET_ID = (will be set after creating budget)
   USER_ID = (will be set after getting users)
   ```

## 🔐 Quick Start - Step-by-Step Testing

### Step 1: Test System Health (No Login Required)
1. **Create new request:**
   - Method: GET
   - URL: `{{BASE_URL}}/api/university/health`
   - Click "Send"
2. **Expected Result:** 
   ```
   Status: 200 OK
   Response: {"success": true, "message": "LibreChat University System API is running"}
   ```

### Step 2: Login to Get Authentication Token
1. **Create new request:**
   - Method: POST
   - URL: `{{BASE_URL}}/api/auth/login`
   - Headers: Content-Type = application/json
   - Body (raw JSON):
   ```json
   {
     "email": "{{EMAIL}}",
     "password": "{{PASSWORD}}"
   }
   ```
2. **Click "Send"**
3. **Expected Result:**
   ```
   Status: 200 OK
   Response: User data with token
   ```
4. **Copy the token** and save it in your environment as `AUTH_TOKEN`

### Step 3: Test University System Overview
1. **Create new request:**
   - Method: GET
   - URL: `{{BASE_URL}}/api/university/admin`
   - Headers: Authorization = Bearer {{AUTH_TOKEN}}
   - Click "Send"
2. **Expected Result:**
   ```
   Status: 200 OK
   Response: System statistics with departments, users, and budgets
   ```

## 🏛️ Testing University System Features

### Step 4: Get All Departments
1. **Create new request:**
   - Method: GET
   - URL: `{{BASE_URL}}/api/university/departments`
   - Headers: Authorization = Bearer {{AUTH_TOKEN}}
   - Click "Send"
2. **Expected Result:**
   ```
   Status: 200 OK
   Response: Array of 18 departments
   ```

### Step 5: Create a Budget
1. **Create new request:**
   - Method: POST
   - URL: `{{BASE_URL}}/api/university/budget`
   - Headers: Authorization = Bearer {{AUTH_TOKEN}}, Content-Type = application/json
   - Body (raw JSON):
   ```json
   {
     "department": "Computer Science",
     "budgetPeriod": "monthly",
     "period": {
       "start": "2025-01-01T00:00:00.000Z",
       "end": "2025-01-31T23:59:59.999Z",
       "month": 1,
       "year": 2025
     },
     "allocations": {
       "premium": 2000,
       "costOptimized": 2000,
       "emergency": 1000,
       "total": 5000
     },
     "limits": {
       "dailyAPILimit": 100,
       "monthlyAPILimit": 3100
     },
     "alerts": {
       "lowBudgetThreshold": 500,
       "highUsageThreshold": 80
     }
   }
   ```
2. **Click "Send"**
3. **Expected Result:** Status 200 with created budget data

### Step 6: View All Budgets
1. **Create new request:**
   - Method: GET
   - URL: `{{BASE_URL}}/api/university/budget`
   - Headers: Authorization = Bearer {{AUTH_TOKEN}}
   - Click "Send"
2. **Expected Result:** Status 200 with array of all budgets (should show 43+ budgets)

### Step 7: Get All Users
1. **Create new request:**
   - Method: GET
   - URL: `{{BASE_URL}}/api/university/users`
   - Headers: Authorization = Bearer {{AUTH_TOKEN}}
   - Click "Send"
2. **Expected Result:** Status 200 with array of all users (should show 23+ users)

## 🧪 Testing Different Endpoints

### Budget Management
1. **Get All Budgets:** Click "Get All Budgets" → Send
2. **Create Budget:** Click "Create Budget" → Send
3. **Update Budget:** Click "Update Budget" → Send (change ID in URL)
4. **Delete Budget:** Click "Delete Budget" → Send (change ID in URL)

### User Management
1. **Get All Users:** Click "Get All Users" → Send
2. **Create User:** Click "Create User" → Send
3. **Update User:** Click "Update User" → Send (change ID in URL)
4. **Delete User:** Click "Delete User" → Send (change ID in URL)

### Department Management
1. **Get All Departments:** Click "Get All Departments" → Send
2. **Create Department:** Click "Create Department" → Send
3. **Update Department:** Click "Update Department" → Send (change ID in URL)
4. **Delete Department:** Click "Delete Department" → Send (change ID in URL)

### Analytics
1. **System Analytics:** Click "System Analytics" → Send
2. **Budget Analytics:** Click "Budget Analytics" → Send
3. **User Analytics:** Click "User Analytics" → Send

## 🔑 Authentication Methods

### Method 1: Admin Login (Recommended)
1. Use the "Admin Login" request
2. Username: `admin@university.edu`
3. Password: `admin123`

### Method 2: Manual Token
1. Get a token from the backend login
2. Copy the token value
3. Go to Environment variables
4. Paste the token in `AUTH_TOKEN` field
5. Save

## 📊 Understanding Responses

### Success Responses (Status 200)
```json
{
  "success": true,
  "data": {
    // Your data here
  }
}
```

### Error Responses (Status 400, 401, 403, 500)
```json
{
  "success": false,
  "error": "Error message",
  "details": "Additional error information"
}
```

## 🎯 Complete Testing Workflow

### Phase 1: Basic System Check (5 minutes)
1. ✅ Health Check - Verify backend is running
2. ✅ Admin Login - Get authentication token
3. ✅ University Overview - Check system statistics

### Phase 2: Data Management (10 minutes)
1. ✅ Get Departments - Verify 18 departments exist
2. ✅ Get Users - Verify 23 users exist  
3. ✅ Get Budgets - Verify 43+ budgets exist
4. ✅ Create New Budget - Test budget creation
5. ✅ Verify New Budget - Check budget appears in list

### Phase 3: Advanced Features (Optional, 5 minutes)
1. ✅ Budget Transfer - Test transferring funds between departments
2. ✅ Error Testing - Try invalid operations to see error handling
3. ✅ Authentication Test - Try accessing without token

## 🚨 Troubleshooting Common Issues

### 1. "Cannot connect to server" / "Connection refused"
**Problem:** Backend server not running
**Solution:** 
- Open terminal in project directory
- Run: `npm run backend:dev`
- Wait for "Server running on port 3080" message

### 2. "401 Unauthorized"
**Problem:** Invalid or expired authentication token
**Solution:**
- Run login request again with correct email/password
- Copy the new token from response
- Update AUTH_TOKEN in environment variables

### 3. "403 Forbidden" 
**Problem:** Insufficient permissions
**Solution:**
- Ensure you're using admin credentials (manthantiwari@zohomail.in)
- Check that user role is "SUPER_ADMIN" in login response

### 4. "500 Internal Server Error"
**Problem:** Server-side error
**Solution:**
- Check the response body for error details
- Verify all required fields are present in your request
- Restart backend server if needed

### 5. "400 Bad Request" - Validation Error
**Problem:** Invalid data format
**Solution:**
- Check that budget allocations total correctly (premium + costOptimized + emergency = total)
- Verify date format is ISO 8601 (YYYY-MM-DDTHH:mm:ss.sssZ)
- Ensure department name exactly matches existing departments

## 🎯 Quick Test Checklist

### Basic Functionality
- [ ] Health Check (200 OK)
- [ ] Admin Login (200 OK)
- [ ] Test Authentication (200 OK)
- [ ] University Overview (200 OK)

### Budget Management
- [ ] Get All Budgets (200 OK)
- [ ] Create Budget (201 Created)
- [ ] Update Budget (200 OK)
- [ ] Delete Budget (200 OK)

### User Management
- [ ] Get All Users (200 OK)
- [ ] Create User (201 Created)
- [ ] Update User (200 OK)
- [ ] Delete User (200 OK)

### Department Management
- [ ] Get All Departments (200 OK)
- [ ] Create Department (201 Created)
- [ ] Update Department (200 OK)
- [ ] Delete Department (200 OK)

### Analytics
- [ ] System Analytics (200 OK)
- [ ] Budget Analytics (200 OK)
- [ ] User Analytics (200 OK)

## 📈 Advanced Testing

### Running Tests in Collection
1. Click on the collection name
2. Click "Run" (▶️ button)
3. Select which requests to run
4. Click "Run University System"

### Automated Testing
1. Click on "Tests" tab in any request
2. View JavaScript test scripts
3. These automatically validate responses

### Environment Switching
1. Create multiple environments (Development, Staging, Production)
2. Switch between them using the dropdown
3. Different configurations for different environments

## 📞 Support

If you encounter issues:
1. Check the troubleshooting section above
2. Verify backend is running on port 3080
3. Ensure your authentication token is valid
4. Check the response body for error details

## 🎉 Next Steps

After completing these tests:
1. Explore the frontend at http://localhost:3090
2. Test the university admin panel
3. Monitor WebSocket connections for real-time updates
4. Review the comprehensive test reports generated

---

**Happy Testing! 🚀**