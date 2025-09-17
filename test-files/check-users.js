const mongoose = require('mongoose');
const { User } = require('./api/db/models');
const Department = require('./api/models/university/Department');

async function checkUsers() {
  try {
    await mongoose.connect('mongodb://localhost:27017/librechat');
    
    // Find all users with their roles
    const users = await User.find({}, 'name email role university').lean();
    console.log('=== ALL USERS ===');
    users.forEach((user, i) => {
      console.log(`${i+1}. ${user.name} (${user.email}) - Role: ${user.role || 'USER'}`);
      if (user.university) {
        console.log(`   University: Department=${user.university.department || 'None'}, Role=${user.university.role || 'None'}`);
      }
    });
    
    // Find departments
    const departments = await Department.find({}).lean();
    console.log('\n=== DEPARTMENTS ===');
    departments.forEach((dept, i) => {
      console.log(`${i+1}. ${dept.name} (Code: ${dept.code})`);
    });
    
    await mongoose.disconnect();
  } catch (error) {
    console.error('Error:', error.message);
  }
}

checkUsers();