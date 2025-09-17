# 🚀 Quick Start: Postman Testing for LibreChat University System

## 📋 What You Need
- ✅ Backend running on port 3080 (should be running now)
- ✅ Postman installed on your computer
- ✅ Your login credentials: manthantiwari@zohomail.in / Man@2023than

## 🎯 5-Minute Quick Test

### Step 1: Install & Open Postman
1. Download from [postman.com/downloads](https://www.postman.com/downloads)
2. Install and open Postman

### Step 2: Test Health Check
1. Click "+" to create new request
2. Method: GET
3. URL: `http://localhost:3080/api/university/health`
4. Click "Send"
5. ✅ Should see: Status 200 + "running" message

### Step 3: Login
1. Create new request
2. Method: POST
3. URL: `http://localhost:3080/api/auth/login`
4. Go to Headers tab: Add `Content-Type` = `application/json`
5. Go to Body tab: Select raw → JSON
6. Paste this:
   ```json
   {
     "email": "manthantiwari@zohomail.in",
     "password": "Man@2023than"
   }
   ```
7. Click "Send"
8. ✅ Should see: Status 200 + user data + token

### Step 4: Copy Your Token
From the login response, copy the long `token` value. You'll need it for the next steps.

### Step 5: Test University Overview
1. Create new request
2. Method: GET
3. URL: `http://localhost:3080/api/university/admin`
4. Headers tab: Add `Authorization` = `Bearer YOUR_TOKEN_HERE` (paste your token)
5. Click "Send"
6. ✅ Should see: System statistics with departments, users, budgets

## 🏛️ Next Steps (Optional)

### View All Departments
- Method: GET
- URL: `http://localhost:3080/api/university/departments`
- Headers: Authorization = Bearer YOUR_TOKEN
- ✅ Should show 18 departments

### View All Budgets  
- Method: GET
- URL: `http://localhost:3080/api/university/budget`
- Headers: Authorization = Bearer YOUR_TOKEN
- ✅ Should show 43+ budgets

### View All Users
- Method: GET
- URL: `http://localhost:3080/api/university/users`
- Headers: Authorization = Bearer YOUR_TOKEN
- ✅ Should show 23+ users

## 🚨 If You Get Errors

### "Cannot connect to server"
- Backend may not be running
- Open terminal and run: `npm run backend:dev`

### "401 Unauthorized"
- Token expired or invalid
- Run login request again to get fresh token

### "403 Forbidden"
- Wrong permissions
- Make sure you're using the admin email: manthantiwari@zohomail.in

## 🎉 Success!
You've successfully tested the LibreChat University System API! You can now explore more endpoints and features.

---

**For detailed guide:** See `postman-testing-guide.md`  
**For pre-built collection:** Import `simple-postman-collection.json`