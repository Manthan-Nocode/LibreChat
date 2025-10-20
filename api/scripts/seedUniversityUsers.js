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

// Sample user data with diverse roles and departments
const SEED_USERS = [
  // Super Administrator (1)
  {
    name: 'Dr. Elena Rodriguez',
    email: 'elena.rodriguez@extensionlabs.edu',
    password: 'superadmin123',
    role: SystemRoles.SUPER_ADMIN,
    businessUnit: 'Administration',
    position: 'Vice Provost'
  },
  
  // Administrators (2)
  {
    name: 'Dr. Sarah Mitchell',
    email: 'sarah.mitchell@extensionlabs.edu',
    password: 'admin123',
    role: SystemRoles.ADMIN,
    businessUnit: 'Computer Science',
    position: 'Department Head'
  },
  {
    name: 'Prof. Michael Chen',
    email: 'michael.chen@extensionlabs.edu', 
    password: 'admin123',
    role: SystemRoles.ADMIN,
    businessUnit: 'Technology Business Unit',
    position: 'CTO'
  },
  
  // Managers (3)
  {
    name: 'Dr. Emily Rodriguez',
    email: 'emily.rodriguez@extensionlabs.edu',
    password: 'manager123',
    role: SystemRoles.MANAGER,
    businessUnit: 'Operations Business Unit',
    position: 'Operations Director'
  },
  {
    name: 'Prof. David Kim',
    email: 'david.kim@extensionlabs.edu',
    password: 'manager123', 
    role: SystemRoles.MANAGER,
    businessUnit: 'Finance Business Unit',
    position: 'Finance Manager'
  },
  {
    name: 'Dr. Lisa Wang',
    email: 'lisa.wang@extensionlabs.edu',
    password: 'manager123',
    role: SystemRoles.MANAGER,
    businessUnit: 'Marketing Business Unit',
    position: 'Marketing Director'
  },
  
  // Employees (14 total)
  {
    name: 'Alex Turner',
    email: 'alex.turner@student.extensionlabs.edu',
    password: 'employee123',
    role: SystemRoles.EMPLOYEE,
    businessUnit: 'Computer Science',
    position: 'PhD Candidate'
  },
  {
    name: 'Priya Patel',
    email: 'priya.patel@student.extensionlabs.edu',
    password: 'employee123',
    role: SystemRoles.EMPLOYEE,
    businessUnit: 'Engineering',
    position: 'Graduate Student'
  },
  {
    name: 'Carlos Mendoza',
    email: 'carlos.mendoza@student.extensionlabs.edu',
    password: 'employee123',
    role: SystemRoles.EMPLOYEE,
    businessUnit: 'Medicine',
    position: 'PhD Student'
  },
  {
    name: 'Jennifer Liu',
    email: 'jennifer.liu@student.extensionlabs.edu',
    password: 'employee123',
    role: SystemRoles.EMPLOYEE,
    businessUnit: 'Physics',
    position: 'Graduate Student'
  },
  {
    name: 'Ryan Anderson',
    email: 'ryan.anderson@student.extensionlabs.edu',
    password: 'employee123',
    role: SystemRoles.EMPLOYEE,
    businessUnit: 'Computer Science',
    position: 'Senior'
  },
  {
    name: 'Sophie Brown',
    email: 'sophie.brown@student.extensionlabs.edu',
    password: 'employee123',
    role: SystemRoles.EMPLOYEE,
    businessUnit: 'Business',
    position: 'Junior'
  },
  {
    name: 'Ethan Davis',
    email: 'ethan.davis@student.extensionlabs.edu',
    password: 'employee123',
    role: SystemRoles.EMPLOYEE,
    businessUnit: 'Engineering',
    position: 'Sophomore'
  },
  {
    name: 'Maya Singh',
    email: 'maya.singh@student.extensionlabs.edu',
    password: 'employee123',
    role: SystemRoles.EMPLOYEE,
    businessUnit: 'Psychology',
    position: 'Senior'
  },
  {
    name: 'Connor Wilson',
    email: 'connor.wilson@student.extensionlabs.edu',
    password: 'employee123',
    role: SystemRoles.EMPLOYEE,
    businessUnit: 'Mathematics',
    position: 'Junior'
  },
  {
    name: 'Isabella Martinez',
    email: 'isabella.martinez@student.extensionlabs.edu',
    password: 'employee123',
    role: SystemRoles.EMPLOYEE,
    businessUnit: 'Biology',
    position: 'Freshman'
  },
  {
    name: 'Tyler Johnson',
    email: 'tyler.johnson@student.extensionlabs.edu',
    password: 'employee123',
    role: SystemRoles.EMPLOYEE,
    businessUnit: 'Chemistry',
    position: 'Senior'
  },
  {
    name: 'Zoe Chen',
    email: 'zoe.chen@student.extensionlabs.edu',
    password: 'employee123',
    role: SystemRoles.EMPLOYEE,
    businessUnit: 'Physics',
    position: 'Sophomore'
  },
  {
    name: 'Jacob Williams',
    email: 'jacob.williams@student.extensionlabs.edu',
    password: 'employee123',
    role: SystemRoles.EMPLOYEE,
    businessUnit: 'History',
    position: 'Junior'
  },
  {
    name: 'Aria Thompson',
    email: 'aria.thompson@student.extensionlabs.edu',
    password: 'employee123',
    role: SystemRoles.EMPLOYEE,
    businessUnit: 'Literature',
    position: 'Senior'
  }
];

// Main seeding function
const seedDatabase = async () => {
  try {
    console.log('🌱 Starting database seeding...');
    
    // Clear existing test users
    console.log('🗑️  Clearing existing test users...');
    await User.deleteMany({ 
      email: { 
        $regex: /@extensionlabs\.edu$|@student\.extensionlabs\.edu$|@staff\.extensionlabs\.edu$/ 
      } 
    });
    
    // Create users
    console.log('👥 Creating users...');
    const createdUsers = [];
    
    for (const userData of SEED_USERS) {
      const hashedPassword = await bcrypt.hash(userData.password, 12);
      
      const user = new User({
        name: userData.name,
        email: userData.email,
        password: hashedPassword,
        username: userData.email.split('@')[0],
        role: userData.role,
        department: userData.department,
        position: userData.position,
        emailVerified: true,
        provider: 'local'
      });
      
      const savedUser = await user.save();
      createdUsers.push(savedUser);
      
      console.log(`✅ Created user: ${userData.name} (${userData.role}) - ${userData.department}`);
    }
    
    console.log('\n🎉 Database seeding completed successfully!');
    console.log('\n📋 Summary:');
    console.log(`👥 Users created: ${createdUsers.length}`);
    
    console.log('\n📊 User Breakdown:');
    const roleBreakdown = {};
    const deptBreakdown = {};
    
    createdUsers.forEach(user => {
      roleBreakdown[user.role] = (roleBreakdown[user.role] || 0) + 1;
      deptBreakdown[user.department] = (deptBreakdown[user.department] || 0) + 1;
    });
    
    console.log('\n🎭 By Role:');
    Object.entries(roleBreakdown).forEach(([role, count]) => {
      console.log(`  ${role}: ${count} users`);
    });
    
    console.log('\n🏢 By Department:');
    Object.entries(deptBreakdown).forEach(([dept, count]) => {
      console.log(`  ${dept}: ${count} users`);
    });
    
    console.log('\n🔐 Login Credentials:');
    console.log('Super Admin: password "superadmin123"');
    console.log('Admins: password "admin123"');
    console.log('Faculty: password "faculty123"'); 
    console.log('Students: password "employee123"');
    
    console.log('\n📧 Sample Login Credentials:');
    console.log('Super Admin - Email: elena.rodriguez@extensionlabs.edu | Password: superadmin123');
    console.log('Admin - Email: sarah.mitchell@extensionlabs.edu | Password: admin123');
    console.log('Faculty - Email: emily.rodriguez@extensionlabs.edu | Password: faculty123');
    console.log('Student - Email: alex.turner@student.extensionlabs.edu | Password: employee123');
    
    console.log('\n💡 Note: University budget and usage tracking will be created when users first access the system.');
    
  } catch (error) {
    console.error('❌ Seeding failed:', error);
    console.error('Stack trace:', error.stack);
  } finally {
    await mongoose.disconnect();
    console.log('📤 Database connection closed.');
  }
};

// Run the seeder
if (require.main === module) {
  connectDB().then(() => {
    seedDatabase();
  });
}

module.exports = { seedDatabase };
