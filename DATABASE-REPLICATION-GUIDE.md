# Full Database Replication Guide

## 📋 Overview
This guide helps you create a complete copy of your LibreChat database - all schemas, indexes, and data.

---

## 🔄 Complete Replication Process

### Step 1: Backup Current Database (Full Copy)

```powershell
# Navigate to project
cd "c:\Users\manth\Downloads\University AI\LibreChat"

# Create full backup
node backup-full-database.js
```

**Output:**
- Creates folder: `database-backups/full-backup-YYYY-MM-DD-HH-MM-SS/`
- Contains:
  - `FULL_BACKUP.json` - Complete backup
  - `RESTORE_INSTRUCTIONS.txt` - How to restore
  - `users.json` - Users collection
  - `companies.json` - Companies collection
  - `companybudgets.json` - Budgets
  - `companyquotas.json` - Quotas
  - `companyusages.json` - Usage records
  - `companyaudits.json` - Audit logs
  - And all other collections...

---

### Step 2: Restore to New/Different Database

#### Option A: Restore to Same Database (Replace Everything)

```powershell
# WARNING: This deletes current data!
node restore-full-database.js "./database-backups/full-backup-2025-10-27" --confirm
```

#### Option B: Restore to Different Database

```powershell
# 1. Change .env to point to new database
# Edit .env file:
MONGO_URI=mongodb://localhost:27017/LibreChat_NEW

# 2. Restore backup
node restore-full-database.js "./database-backups/full-backup-2025-10-27" --confirm
```

#### Option C: Restore Single Collection

```powershell
# Restore only users
node restore-full-database.js "./database-backups/full-backup-2025-10-27" --collection=users --confirm

# Restore only companies
node restore-full-database.js "./database-backups/full-backup-2025-10-27" --collection=companies --confirm
```

---

## 📦 What Gets Backed Up

### ✅ Everything Included:
- All collection schemas
- All documents (100% data)
- All indexes (performance)
- Collection statistics
- MongoDB version info
- Timestamps

### Collections Backed Up:
- `users` - All user accounts
- `companies` - Company/organization data
- `companybudgets` - Budget settings
- `companyquotas` - Token quotas
- `companyusages` - Usage tracking
- `companyaudits` - Audit logs
- `companypolicies` - Policies
- `conversations` - Chat history
- `messages` - All messages
- `files` - File metadata
- And more...

---

## 🎯 Common Use Cases

### Use Case 1: Move to New Server
```powershell
# On OLD server:
node backup-full-database.js
# Copy database-backups folder to new server

# On NEW server:
node restore-full-database.js "./database-backups/full-backup-XXXX" --confirm
```

### Use Case 2: Create Development Copy
```powershell
# Backup production
node backup-full-database.js

# Change .env to development database
MONGO_URI=mongodb://localhost:27017/LibreChat_DEV

# Restore to dev
node restore-full-database.js "./database-backups/full-backup-XXXX" --confirm
```

### Use Case 3: Test New Features Safely
```powershell
# Backup before testing
node backup-full-database.js

# Test new features...
# If something breaks:

# Restore backup
node restore-full-database.js "./database-backups/full-backup-XXXX" --confirm
```

### Use Case 4: Share Database Structure with Team
```powershell
# Create backup
node backup-full-database.js

# Share the database-backups folder
# Team member runs:
node restore-full-database.js "./database-backups/full-backup-XXXX" --confirm
```

---

## 🔍 Backup File Structure

```
database-backups/
└── full-backup-2025-10-27-14-30-00/
    ├── FULL_BACKUP.json          (Complete backup - all collections)
    ├── RESTORE_INSTRUCTIONS.txt  (How to restore)
    ├── users.json                (Users collection only)
    ├── companies.json            (Companies collection only)
    ├── companybudgets.json       (Budgets collection only)
    ├── companyquotas.json        (Quotas collection only)
    ├── companyusages.json        (Usage collection only)
    ├── companyaudits.json        (Audits collection only)
    └── ... (all other collections)
```

---

## ⚠️ Important Notes

### Safety:
- ✅ Backup is READ-ONLY (doesn't change source)
- ⚠️ Restore DELETES existing data (requires --confirm)
- 💡 Always backup before restore

### Performance:
- Large databases (>1GB) may take 5-10 minutes
- Backup files can be 50-500MB depending on data
- Restore is slower than backup (rebuilding indexes)

### Security:
- ⚠️ Backups contain sensitive data (passwords, emails, etc.)
- 🔒 Don't commit backups to GitHub
- 🔒 Store securely (encrypted drive recommended)
- ✅ Backups are in `.gitignore` (already protected)

---

## 🆘 Troubleshooting

### "Cannot connect to MongoDB"
```powershell
# Check if MongoDB is running:
Get-Process -Name mongod

# Start MongoDB:
net start MongoDB
```

### "Backup directory not found"
```powershell
# Check the exact path:
dir ".\database-backups"

# Use quotes for paths with spaces:
node restore-full-database.js ".\database-backups\full-backup-2025-10-27" --confirm
```

### "Out of memory"
```powershell
# For very large databases, increase Node.js memory:
node --max-old-space-size=4096 backup-full-database.js
```

---

## 📞 Quick Reference

```powershell
# Backup (safe, no changes)
node backup-full-database.js

# Restore ALL (destructive, needs --confirm)
node restore-full-database.js "./database-backups/BACKUP-FOLDER" --confirm

# Restore ONE collection (less destructive)
node restore-full-database.js "./database-backups/BACKUP-FOLDER" --collection=users --confirm

# List backups
dir database-backups

# Check backup contents
cat ".\database-backups\BACKUP-FOLDER\RESTORE_INSTRUCTIONS.txt"
```

---

## ✅ Success Checklist

After restore, verify:
- [ ] Users can log in
- [ ] Admin panel loads
- [ ] Company data shows correctly
- [ ] Quotas are enforced
- [ ] Usage tracking works
- [ ] Audit logs appear
- [ ] All features functional

---

**Need help?** Check the `RESTORE_INSTRUCTIONS.txt` file in your backup folder!
