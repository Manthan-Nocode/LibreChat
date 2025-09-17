# 🚀 LIBRECHAT UNIVERSITY SYSTEM - POSTMAN TESTING GUIDE

## 📋 **SETUP INSTRUCTIONS**

### **1. INSTALL POSTMAN**
If you don't have Postman installed:
1. Go to [https://www.postman.com/downloads/](https://www.postman.com/downloads/)
2. Download and install Postman for your operating system
3. Create a free Postman account or sign in

### **2. IMPORT COLLECTION AND ENVIRONMENT**

#### **Import Collection:**
1. Open Postman
2. Click "Import" in the top-left corner
3. Select "File" and browse to: `C:\Users\manth\Downloads\University AI\LibreChat\postman-collection.json`
4. Click "Import"

#### **Import Environment:**
1. Click the "Environments" tab (looks like a gear icon ⚙️)
2. Click "Import"
3. Select "File" and browse to: `C:\Users\manth\Downloads\University AI\LibreChat\postman-environment.json`
4. Click "Import"
5. Select the "LibreChat University Environment" from the environment dropdown

### **3. CONFIGURE ENVIRONMENT VARIABLES**
Before testing, you may need to update some environment variables:

1. **Login Credentials** (if different from defaults):
   - `login_email`: Your university email (default: admin@university.edu)
   - `login_password`: Your password (default: admin123)

2. **API Base URL** (if your backend runs on different port):
   - `base_url`: Should be `http://localhost:3080/api`

---

## 🔐 **AUTHENTICATION TESTING**

### **Step 1: User Login**
1. Go to the "🔐 Authentication" folder
2. Click on "1. User Login"
3. Click "Send"
4. **Expected Response:** 
   ```json
   {
     "user": {
       "id": "64f8b9e1a2c3d4e5f6a7b8c9",
       "email": "admin@university.edu",
       "role": "SUPER_ADMIN",
       "name": "System Administrator"
     },
     "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
   }
   ```

### **Step 2: Save JWT Token**
1. Copy the token from the login response
2. Go to Environment variables
3. Update `jwt_token` with the copied token
4. Click "Save"

### **Step 3: Test Authentication**
1. Go to "2. Get Current User"
2. Click "Send"
3. **Expected Response:** Your user information with 200 status

---

## 🎓 **UNIVERSITY SYSTEM TESTING**

### **Step 1: System Health Check**
1. Go to "🎓 University System" folder
2. Click "1. System Health Check"
3. Click "Send"
4. **Expected Response:**
   ```json
   {
     "success": true,
     "message": "University AI features are operational",
     "features": {
       "admin": "enabled",
       "budget": "enabled",
       "compliance": "enabled"
     }
   }
   ```

### **Step 2: Admin Budget Overview** (Admin only)
1. Click "2. Admin Budget Overview"
2. Click "Send"
3. **Expected Response:** Comprehensive budget data with department breakdowns

---

## 👥 **USER MANAGEMENT TESTING**

### **Step 1: Get All Users**
1. Go to "👥 User Management" folder
2. Click "1. Get All Users"
3. Click "Send"
4. **Expected Response:** List of all users with their departments and roles

### **Step 2: Create New User** (Admin only)
1. Click "2. Create User"
2. Modify the request body with your desired user details
3. Click "Send"
4. **Expected Response:** Created user with assigned ID

### **Step 3: Update User** (Admin only)
1. First, get a user ID from "Get All Users" response
2. Set the `user_id` environment variable
3. Click "3. Update User"
4. Modify request body with updated information
5. Click "Send"

---

## 🏢 **DEPARTMENT MANAGEMENT TESTING**

### **Step 1: Get All Departments**
1. Go to "🏢 Department Management" folder
2. Click "1. Get All Departments"
3. Click "Send"
4. **Expected Response:** List of all 18 departments with statistics

### **Step 2: Create Department** (Admin only)
1. Click "2. Create Department"
2. Modify request body with department details
3. Click "Send"
4. **Expected Response:** Created department with ID

---

## 💰 **BUDGET MANAGEMENT TESTING**

### **Step 1: Get All Budgets**
1. Go to "💰 Budget Management" folder
2. Click "1. Get Budgets"
3. Click "Send"
4. **Expected Response:** List of all department budgets

### **Step 2: Create Budget** (Admin only)
1. Click "2. Create Budget"
2. Modify request body with budget allocation details
3. Click "Send"
4. **Expected Response:** Created budget with ID

### **Step 3: Budget Transfer** (Admin only)
1. Click "4. Budget Transfer"
2. Modify request body with transfer details
3. Click "Send"
4. **Expected Response:** Transfer confirmation

---

## 📊 **ANALYTICS TESTING**

### **Step 1: System Analytics**
1. Go to "📊 Analytics & Reports" folder
2. Click "1. System Analytics"
3. Click "Send"
4. **Expected Response:** System-wide usage statistics

### **Step 2: Department Analytics**
1. Click "2. Department Analytics"
2. Click "Send"
3. **Expected Response:** Department-specific performance metrics

---

## 🔍 **TROUBLESHOOTING**

### **Common Issues:**

#### **1. Authentication Errors (401 Unauthorized)**
- **Problem:** JWT token expired or invalid
- **Solution:** 
  1. Run "User Login" again
  2. Copy new token to environment variables
  3. Retry the failed request

#### **2. Permission Errors (403 Forbidden)**
- **Problem:** User role doesn't have required permissions
- **Solution:** 
  1. Check your user role in "Get Current User"
  2. Admin-only endpoints require: SUPER_ADMIN, UNIVERSITY_ADMIN
  3. Use admin credentials for full access

#### **3. Connection Errors**
- **Problem:** Backend server not running
- **Solution:** 
  1. Check if backend is running on port 3080
  2. Restart backend: `npm run backend:dev`
  3. Verify `base_url` environment variable

#### **4. Not Found Errors (404)**
- **Problem:** API endpoint doesn't exist
- **Solution:** 
  1. Verify endpoint URL in collection
  2. Check backend logs for route errors
  3. Ensure university routes are properly mounted

---

## 📈 **TESTING CHECKLIST**

### **Basic Functionality:**
- [ ] User login/logout working
- [ ] JWT token authentication working
- [ ] System health check responding
- [ ] Basic user information retrieval

### **Admin Functions:**
- [ ] User creation and management
- [ ] Department management
- [ ] Budget allocation and transfers
- [ ] Compliance status checking

### **Data Operations:**
- [ ] Analytics and reporting
- [ ] Data export functionality
- [ ] Budget monitoring
- [ ] User statistics

### **Security:**
- [ ] Authentication required for protected endpoints
- [ ] Role-based access control working
- [ ] Proper error messages for unauthorized access

---

## 🎯 **SUCCESS CRITERIA**

Your testing is successful when:

### **✅ All Core Endpoints Working:**
- Authentication system functional
- University system responding
- Basic data retrieval working

### **✅ Admin Features Working:**
- User management operations
- Department administration
- Budget control and transfers

### **✅ Data Analytics Working:**
- System statistics available
- Department metrics accessible
- Export functionality operational

### **✅ Security Measures Working:**
- JWT token authentication
- Role-based permissions
- Proper error handling

---

## 📞 **SUPPORT**

If you encounter issues:

1. **Check System Status:**
   - Backend: `http://localhost:3080/health`
   - Frontend: `http://localhost:3090`

2. **Review Logs:**
   - Backend console output
   - Browser developer tools (F12)
   - Postman console for detailed errors

3. **Verify Environment:**
   - All services running
   - Correct environment variables
   - Proper authentication setup

---

## 🚀 **READY TO TEST!**

Your LibreChat University System is ready for comprehensive Postman testing! 

**Next Steps:**
1. ✅ Import the collection and environment
2. ✅ Configure your credentials
3. ✅ Start with authentication testing
4. ✅ Progress through each feature area
5. ✅ Document any issues found

**Happy Testing!** 🎉

---

*Generated for LibreChat University System Testing*  
*Created: September 12, 2025*