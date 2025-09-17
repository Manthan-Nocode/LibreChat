const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { User } = require('./api/db/models');

// MongoDB connection
const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/LibreChat';

async function changePassword() {
    try {
        console.log('Connecting to MongoDB...');
        await mongoose.connect(MONGO_URI);
        console.log('✅ Connected to MongoDB');

        // Find the user by email
        const userEmail = 'manthantiwari@zohomail.in';
        const user = await User.findOne({ email: userEmail });
        
        if (!user) {
            console.log('❌ User not found:', userEmail);
            return;
        }

        console.log('✅ User found:', user.name, user.email);

        // Get new password from command line argument or prompt
        const newPassword = process.argv[2];
        if (!newPassword) {
            console.log('❌ Please provide new password as command line argument');
            console.log('Usage: node change-password.js "new-password-here"');
            return;
        }

        // Hash the new password
        console.log('🔐 Hashing new password...');
        const hashedPassword = await bcrypt.hash(newPassword, 10);

        // Update user password
        user.password = hashedPassword;
        await user.save();

        console.log('✅ Password changed successfully!');
        console.log('📧 Email:', userEmail);
        console.log('👤 Name:', user.name);
        console.log('🔑 Role:', user.role);
        
    } catch (error) {
        console.error('❌ Error changing password:', error);
    } finally {
        await mongoose.disconnect();
        console.log('🔌 Disconnected from MongoDB');
    }
}

// Run the password change
changePassword();