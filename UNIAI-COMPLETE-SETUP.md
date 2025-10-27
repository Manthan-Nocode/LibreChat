# UNIAI Complete Setup Guide
**Everything you need to get UNIAI running with your database + API keys**

---

## 🎯 Quick Setup (5 Minutes)

### Step 1: Clone UNIAI Repository
```powershell
# Clone to your machine
git clone https://github.com/Manthan-Nocode/UNIAI.git
cd UNIAI

# Switch to admin branch
git checkout Admin-Panel-developement
```

---

### Step 2: Install Dependencies
```powershell
# Install backend
npm install

# Install frontend
cd client
npm install
cd ..
```

---

### Step 3: Setup Environment Variables (.env)

Create `.env` file in root with your keys:

```env
# =====================
# MONGODB
# =====================
MONGO_URI=mongodb://localhost:27017/LibreChat
# Or use MongoDB Atlas:
# MONGO_URI=mongodb+srv://username:password@cluster.mongodb.net/LibreChat

# =====================
# OPENAI (Main AI)
# =====================
OPENAI_API_KEY=your-openai-key-here

# =====================
# GOOGLE VERTEX AI (RAG)
# =====================
GOOGLE_APPLICATION_CREDENTIALS=./uniai-rag-key.json
GOOGLE_PROJECT_ID=your-project-id
GOOGLE_LOCATION=us-central1

# =====================
# SUPABASE (Vector DB for RAG)
# =====================
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_KEY=your-supabase-key

# =====================
# SESSION & SECURITY
# =====================
SESSION_SECRET=your-long-random-string-here
JWT_SECRET=another-long-random-string
CREDS_KEY=encryption-key-here
CREDS_IV=encryption-iv-here

# =====================
# APP CONFIG
# =====================
HOST=localhost
PORT=3080
NODE_ENV=development

# =====================
# FRONTEND
# =====================
VITE_APP_TITLE=UNIAI Admin Panel
VITE_SHOW_LANDING_PAGE=false
```

---

### Step 4: Add Your Google Service Account Key

Copy your RAG service account key file:
```powershell
# Copy from your current project
copy "C:\path\to\your\uniai-rag-key.json" .\uniai-rag-key.json
```

---

### Step 5: Setup Database

**Option A: Restore from backup** (if you have one)
```powershell
node restore-full-database.js "path-to-backup-folder" --confirm
```

**Option B: Start fresh with sample data**
```powershell
node setup-new-database.js --confirm
```

This creates:
- Admin user: `admin@default.com` / `admin123`
- Regular user: `user@default.com` / `user123`
- Default company with budgets and quotas

---

### Step 6: Start the Application

```powershell
# Terminal 1: Start backend
npm run backend:dev

# Terminal 2: Start frontend
npm run frontend:dev
```

Open: `http://localhost:3080`

---

## 🔑 Where to Get Your Keys

### OpenAI API Key
1. Go to: https://platform.openai.com/api-keys
2. Create new secret key
3. Copy to `.env` → `OPENAI_API_KEY`

### Google Vertex AI
1. Go to: https://console.cloud.google.com/
2. Enable Vertex AI API
3. Create Service Account
4. Download JSON key → save as `uniai-rag-key.json`
5. Get project ID → `.env` → `GOOGLE_PROJECT_ID`

### Supabase (Vector Database)
1. Go to: https://supabase.com/dashboard
2. Create new project
3. Go to Settings → API
4. Copy URL → `.env` → `SUPABASE_URL`
5. Copy service_role key → `.env` → `SUPABASE_SERVICE_KEY`

### Session Secrets
Generate random strings:
```powershell
# In Node.js or online
require('crypto').randomBytes(32).toString('hex')
```

---

## 📦 Complete File Structure

```
UNIAI/
├── .env                          ← YOUR KEYS (create this)
├── uniai-rag-key.json           ← GOOGLE KEY (copy this)
├── librechat.yaml               ← AI config
├── package.json
├── backup-full-database.js      ← Backup script
├── restore-full-database.js     ← Restore script
├── setup-new-database.js        ← Fresh DB setup
├── DATABASE-REPLICATION-GUIDE.md
│
├── api/                         ← Backend code
│   ├── server/
│   ├── models/
│   ├── middleware/
│   └── ...
│
├── client/                      ← Frontend code
│   ├── src/
│   └── ...
│
└── database-backups/            ← Your backups (not in git)
    └── full-backup-XXXX/
```

---

## ✅ Checklist Before Running

- [ ] `.env` file created with all keys
- [ ] `uniai-rag-key.json` in root folder
- [ ] MongoDB installed and running
- [ ] Node.js installed (v18+)
- [ ] Dependencies installed (`npm install`)
- [ ] Database setup (restore backup OR run setup script)

---

## 🚀 After Setup

1. Login at `http://localhost:3080`
2. Use admin account to access admin panel
3. Check `/admin` route for admin dashboard
4. Test AI chat (uses OpenAI)
5. Test RAG search (uses Vertex AI + Supabase)

---

## 🔒 Security Notes

**NEVER commit to GitHub:**
- ❌ `.env` file (already in .gitignore)
- ❌ `uniai-rag-key.json` (already in .gitignore)
- ❌ `database-backups/` folder (already in .gitignore)

**Safe to commit:**
- ✅ All code files
- ✅ Setup scripts
- ✅ Documentation

---

## 🆘 Troubleshooting

### "Cannot connect to MongoDB"
```powershell
# Start MongoDB service
net start MongoDB
```

### "Module not found"
```powershell
# Reinstall dependencies
rm -rf node_modules
npm install
```

### "Port 3080 already in use"
```powershell
# Kill process on port 3080
Get-Process -Id (Get-NetTCPConnection -LocalPort 3080).OwningProcess | Stop-Process -Force
```

### "Google credentials not found"
- Make sure `uniai-rag-key.json` is in root folder
- Check `.env` has correct `GOOGLE_APPLICATION_CREDENTIALS` path

---

## 📞 Quick Commands Reference

```powershell
# Full backup
node backup-full-database.js

# Restore backup
node restore-full-database.js "backup-folder" --confirm

# Fresh database
node setup-new-database.js --confirm

# Start backend
npm run backend:dev

# Start frontend (in client folder)
cd client
npm run dev

# Install all dependencies
npm install && cd client && npm install
```

---

**You're all set!** 🎉

UNIAI is now your complete, standalone project with everything you need!
