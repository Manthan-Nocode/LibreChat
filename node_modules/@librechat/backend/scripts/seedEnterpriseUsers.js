const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

// Load environment variables
require('dotenv').config();

// Import models using the correct path
const { User } = require('../db/models');
const { SystemRoles } = require('librechat-data-provider');

// Connect to MongoDB
const connectDB = async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI);
    console.log('✅ MongoDB connected for seeding...');
  } catch (error) {
    console.error('❌ MongoDB connection error:', error);
    process.exit(1);
  }
};

// Enterprise seed data with business roles and units
const SEED_USERS = [
  // Super Administrator (1)
  {
    name: 'Dr. Elena Rodriguez',
    email: 'elena.rodriguez@company.com',
    password: 'superadmin123',
    role: SystemRoles.SUPER_ADMIN,
    businessUnit: 'Administration',
    position: 'Chief Operating Officer'
  },
  
  // Administrators (2)
  {
    name: 'Dr. Sarah Mitchell',
    email: 'sarah.mitchell@company.com',
    password: 'admin123',
    role: SystemRoles.ADMIN,
    businessUnit: 'Technology',
    position: 'VP of Technology'
  },
  {
    name: 'Michael Chen',
    email: 'michael.chen@company.com', 
    password: 'admin123',
    role: SystemRoles.ADMIN,
    businessUnit: 'Operations',
    position: 'Chief Technology Officer'
  },
  
  // C-Level Executives (3)
  {
    name: 'Jennifer Williams',
    email: 'jennifer.williams@company.com',
    password: 'clevel123',
    role: SystemRoles.C_LEVEL,
    businessUnit: 'Strategy',
    position: 'Chief Strategy Officer'
  },
  {
    name: 'Robert Taylor',
    email: 'robert.taylor@company.com',
    password: 'clevel123',
    role: SystemRoles.C_LEVEL,
    businessUnit: 'Finance',
    position: 'Chief Financial Officer'
  },
  {
    name: 'Amanda Foster',
    email: 'amanda.foster@company.com',
    password: 'clevel123',
    role: SystemRoles.C_LEVEL,
    businessUnit: 'Digital',
    position: 'Chief Digital Officer'
  },
  
  // Managers (5)
  {
    name: 'Dr. Emily Rodriguez',
    email: 'emily.rodriguez@company.com',
    password: 'manager123',
    role: SystemRoles.MANAGER,
    businessUnit: 'Operations',
    position: 'Operations Director'
  },
  {
    name: 'David Kim',
    email: 'david.kim@company.com',
    password: 'manager123', 
    role: SystemRoles.MANAGER,
    businessUnit: 'Finance',
    position: 'Finance Manager'
  },
  {
    name: 'Dr. Lisa Wang',
    email: 'lisa.wang@company.com',
    password: 'manager123',
    role: SystemRoles.MANAGER,
    businessUnit: 'Marketing',
    position: 'Marketing Director'
  },
  {
    name: 'James Patterson',
    email: 'james.patterson@company.com',
    password: 'manager123',
    role: SystemRoles.MANAGER,
    businessUnit: 'HR',
    position: 'HR Director'
  },
  {
    name: 'Maria Garcia',
    email: 'maria.garcia@company.com',
    password: 'manager123',
    role: SystemRoles.MANAGER,
    businessUnit: 'Customer Experience',
    position: 'CX Manager'
  },
  
  // Employees (14 total)
  {
    name: 'Alex Turner',
    email: 'alex.turner@company.com',
    password: 'employee123',
    role: SystemRoles.EMPLOYEE,
    businessUnit: 'Technology',
    position: 'Senior Developer'
  },
  {
    name: 'Priya Patel',
    email: 'priya.patel@company.com',
    password: 'employee123',
    role: SystemRoles.EMPLOYEE,
    businessUnit: 'Digital',
    position: 'Digital Analyst'
  },
  {
    name: 'Carlos Mendoza',
    email: 'carlos.mendoza@company.com',
    password: 'employee123',
    role: SystemRoles.EMPLOYEE,
    businessUnit: 'Strategy',
    position: 'Strategy Consultant'
  },
  {
    name: 'Jennifer Liu',
    email: 'jennifer.liu@company.com',
    password: 'employee123',
    role: SystemRoles.EMPLOYEE,
    businessUnit: 'Data & Analytics',
    position: 'Data Scientist'
  },
  {
    name: 'Ryan Anderson',
    email: 'ryan.anderson@company.com',
    password: 'employee123',
    role: SystemRoles.EMPLOYEE,
    businessUnit: 'Operations',
    position: 'Operations Analyst'
  },
  {
    name: 'Sophie Brown',
    email: 'sophie.brown@company.com',
    password: 'employee123',
    role: SystemRoles.EMPLOYEE,
    businessUnit: 'Marketing',
    position: 'Marketing Specialist'
  },
  {
    name: 'Ethan Davis',
    email: 'ethan.davis@company.com',
    password: 'employee123',
    role: SystemRoles.EMPLOYEE,
    businessUnit: 'Finance',
    position: 'Financial Analyst'
  },
  {
    name: 'Maya Singh',
    email: 'maya.singh@company.com',
    password: 'employee123',
    role: SystemRoles.EMPLOYEE,
    businessUnit: 'HR',
    position: 'HR Specialist'
  },
  {
    name: 'Connor Wilson',
    email: 'connor.wilson@company.com',
    password: 'employee123',
    role: SystemRoles.EMPLOYEE,
    businessUnit: 'Technology',
    position: 'DevOps Engineer'
  },
  {
    name: 'Isabella Martinez',
    email: 'isabella.martinez@company.com',
    password: 'employee123',
    role: SystemRoles.EMPLOYEE,
    businessUnit: 'Customer Experience',
    position: 'Customer Success Manager'
  },
  {
    name: 'Tyler Johnson',
    email: 'tyler.johnson@company.com',
    password: 'employee123',
    role: SystemRoles.EMPLOYEE,
    businessUnit: 'Risk & Compliance',
    position: 'Compliance Officer'
  },
  {
    name: 'Zoe Chen',
    email: 'zoe.chen@company.com',
    password: 'employee123',
    role: SystemRoles.EMPLOYEE,
    businessUnit: 'Digital',
    position: 'UX Designer'
  },
  {
    name: 'Jacob Williams',
    email: 'jacob.williams@company.com',
    password: 'employee123',
    role: SystemRoles.EMPLOYEE,
    businessUnit: 'Data & Analytics',
    position: 'Business Intelligence Analyst'
  },
  {
    name: 'Aria Thompson',
    email: 'aria.thompson@company.com',
    password: 'employee123',
    role: SystemRoles.EMPLOYEE,
    businessUnit: 'Strategy',
    position: 'Business Analyst'
  }
];

// Seed function
const seedUsers = async () => {
  try {
    // Clear existing enterprise users
    console.log('🧹 Clearing existing enterprise users...');
    const deleteResult = await User.deleteMany({ 
      email: { 
        $regex: /@company\.com$/
      } 
    });
    console.log(`✅ Deleted ${deleteResult.deletedCount} existing users`);

    // Create new users
    console.log('\n🌱 Creating enterprise seed users...');
    for (const userData of SEED_USERS) {
      const hashedPassword = await bcrypt.hash(userData.password, 10);
      
      const user = await User.create({
        name: userData.name,
        username: userData.email.split('@')[0],
        email: userData.email,
        password: hashedPassword,
        provider: 'local',
        role: userData.role,
        businessUnit: userData.businessUnit,
        department: userData.businessUnit, // Backward compatibility
        position: userData.position,
        emailVerified: true,
        quota: {
          monthlyBudget: 
            userData.role === SystemRoles.C_LEVEL ? 5000 :
            userData.role === SystemRoles.ADMIN ? 3000 :
            userData.role === SystemRoles.MANAGER ? 1000 : 200,
          dailyTokenLimit: 
            userData.role === SystemRoles.C_LEVEL ? 1000000 :
            userData.role === SystemRoles.ADMIN ? 500000 :
            userData.role === SystemRoles.MANAGER ? 200000 : 50000,
          currentSpent: 0,
          tokensUsed: 0
        }
      });

      console.log(`✅ Created user: ${userData.name} (${userData.role}) - ${userData.businessUnit}`);
    }

    // Summary statistics
    const users = await User.find({ email: { $regex: /@company\.com$/ } });
    const roleBreakdown = {};
    const buBreakdown = {};

    users.forEach(user => {
      roleBreakdown[user.role] = (roleBreakdown[user.role] || 0) + 1;
      buBreakdown[user.businessUnit] = (buBreakdown[user.businessUnit] || 0) + 1;
    });

    console.log('\n📊 Seeding Summary:');
    console.log(`Total Users Created: ${users.length}`);
    console.log('\n👥 By Role:');
    Object.entries(roleBreakdown).forEach(([role, count]) => {
      console.log(`  ${role}: ${count}`);
    });
    console.log('\n🏢 By Business Unit:');
    Object.entries(buBreakdown).forEach(([bu, count]) => {
      console.log(`  ${bu}: ${count}`);
    });

    console.log('\n🔐 Default Passwords:');
    console.log('Super Admin: password "superadmin123"');
    console.log('Admin: password "admin123"');
    console.log('C-Level: password "clevel123"');
    console.log('Managers: password "manager123"'); 
    console.log('Employees: password "employee123"');

    console.log('\n📧 Sample Login Credentials:');
    console.log('C-Level - Email: jennifer.williams@company.com | Password: clevel123');
    console.log('Manager - Email: emily.rodriguez@company.com | Password: manager123');
    console.log('Employee - Email: alex.turner@company.com | Password: employee123');

  } catch (error) {
    console.error('❌ Error during seeding:', error);
    throw error;
  }
};

// Main execution
const main = async () => {
  try {
    await connectDB();
    await seedUsers();
    console.log('\n✅ Enterprise user seeding completed successfully!');
    process.exit(0);
  } catch (error) {
    console.error('❌ Seeding failed:', error);
    process.exit(1);
  }
};

// Run if executed directly
if (require.main === module) {
  main();
}

module.exports = { seedUsers, SEED_USERS };
