const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { User } = require('./api/db/models');
const { SystemRoles } = require('librechat-data-provider');
require('dotenv').config();

async function createTestUsers() {
  try {
    // Connect to MongoDB
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/LibreChat');

    console.log('Connected to database. Creating test users...\n');

    // Create super admin user
    const superAdminPassword = await bcrypt.hash('admin123', 10);
    const superAdmin = new User({
      email: 'admin@librechat.edu',
      name: 'Super Admin',
      username: 'superadmin',
      password: superAdminPassword,
      role: SystemRoles.SUPER_ADMIN,
      provider: 'local',
      emailVerified: true,
      university: {
        department: 'IT Administration',
        position: 'System Administrator',
        status: 'active',
        joinDate: new Date()
      }
    });

    // Create admin user
    const adminPassword = await bcrypt.hash('admin123', 10);
    const admin = new User({
      email: 'elena.rodriguez@extensionlabs.edu',
      name: 'Elena Rodriguez',
      username: 'elena.rodriguez',
      password: adminPassword,
      role: SystemRoles.ADMIN,
      provider: 'local',
      emailVerified: true,
      university: {
        department: 'Computer Science',
        position: 'Department Head',
        status: 'active',
        joinDate: new Date()
      }
    });

    // Create university admin user
    const universityAdminPassword = await bcrypt.hash('university123', 10);
    const universityAdmin = new User({
      email: 'university.admin@librechat.edu',
      name: 'University Admin',
      username: 'universityadmin',
      password: universityAdminPassword,
      role: SystemRoles.USER,
      isUniversityAdmin: true,
      provider: 'local',
      emailVerified: true,
      university: {
        department: 'Administration',
        position: 'University Administrator',
        status: 'active',
        joinDate: new Date()
      }
    });

    // Create regular user
    const regularPassword = await bcrypt.hash('user123', 10);
    const regularUser = new User({
      email: 'user@example.com',
      name: 'Regular User',
      username: 'regularuser',
      password: regularPassword,
      role: SystemRoles.USER,
      provider: 'local',
      emailVerified: true,
      university: {
        department: 'Student Affairs',
        position: 'Student',
        status: 'active',
        joinDate: new Date()
      }
    });

    // Save all users
    await superAdmin.save();
    await admin.save();
    await universityAdmin.save();
    await regularUser.save();

    console.log('Test users created successfully:\n');
    console.log('1. Super Admin:');
    console.log(`   Email: admin@librechat.edu`);
    console.log(`   Password: admin123`);
    console.log(`   Role: ${SystemRoles.SUPER_ADMIN}`);
    console.log();

    console.log('2. Admin User:');
    console.log(`   Email: elena.rodriguez@extensionlabs.edu`);
    console.log(`   Password: admin123`);
    console.log(`   Role: ${SystemRoles.ADMIN}`);
    console.log();

    console.log('3. University Admin:');
    console.log(`   Email: university.admin@librechat.edu`);
    console.log(`   Password: university123`);
    console.log(`   Role: ${SystemRoles.USER}`);
    console.log(`   isUniversityAdmin: true`);
    console.log();

    console.log('4. Regular User:');
    console.log(`   Email: user@example.com`);
    console.log(`   Password: user123`);
    console.log(`   Role: ${SystemRoles.USER}`);
    console.log();

    await mongoose.disconnect();
    console.log('Database connection closed');

  } catch (error) {
    console.error('Error:', error);
    process.exit(1);
  }
}

createTestUsers();