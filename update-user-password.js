const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');

// Connect to MongoDB
const connectDB = async () => {
  try {
    const uri = process.env.MONGODB_URI || process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/LibreChat';
    console.log(`🔌 Connecting to MongoDB: ${uri}`);
    await mongoose.connect(uri, {});
    console.log('✅ Connected to MongoDB');
  } catch (error) {
    console.error('❌ MongoDB connection error:', error);
    process.exit(1);
  }
};

// Use the existing User model from the project
const User = mongoose.models.User || mongoose.model('User', new mongoose.Schema({
  email: { type: String, required: true, unique: true },
  name: { type: String },
  password: { type: String },
  role: { type: String },
  provider: { type: String, default: 'local' },
}));

const updatePassword = async () => {
  try {
    await connectDB();

    // First, let's see what collections exist
    const collections = await mongoose.connection.db.listCollections().toArray();
    console.log('📋 Available collections:', collections.map(c => c.name));

    const userEmail = 'manthantiwari@zohomail.in';
    const newPassword = 'Man@2023than';

    console.log(`\n🔧 Updating password for user: ${userEmail}`);

    // Try to find user in different collections
    let user = null;
    const collectionsToTry = ['users', 'User', 'user'];

    for (const collectionName of collectionsToTry) {
      try {
        const collection = mongoose.connection.db.collection(collectionName);
        user = await collection.findOne({ email: userEmail });
        if (user) {
          console.log(`✅ User found in collection: ${collectionName}`);
          break;
        }
      } catch (error) {
        console.log(`❌ Collection ${collectionName} not accessible`);
      }
    }

    if (!user) {
      console.error(`❌ User not found: ${userEmail}`);
      process.exit(1);
    }

    console.log(`👤 User found: ${user.name} (${user.email})`);
    console.log(`🔑 Current role: ${user.role}`);
    console.log(`🔐 Current password set: ${user.password ? 'Yes' : 'No'}`);

    // Hash the new password
    const salt = bcrypt.genSaltSync(10);
    const hashedPassword = bcrypt.hashSync(newPassword, salt);

    // Update user password using the collection directly
    const collection = mongoose.connection.db.collection('users');
    const result = await collection.updateOne(
      { email: userEmail },
      {
        $set: {
          password: hashedPassword,
          provider: 'local',
          updatedAt: new Date()
        }
      }
    );

    console.log(`✅ Password updated successfully for ${userEmail}`);
    console.log(`🔐 New password: ${newPassword}`);
    console.log(`🛡️ Password hashed and saved to database`);
    console.log(`📊 Update result: ${result.modifiedCount} document(s) modified`);

    // Verify the password update
    const updatedUser = await collection.findOne({ email: userEmail });
    console.log(`✅ Verification - Password set: ${updatedUser.password ? 'Yes' : 'No'}`);

    // Test password comparison
    const isMatch = bcrypt.compareSync(newPassword, updatedUser.password);
    console.log(`✅ Verification - Password comparison: ${isMatch ? 'Success' : 'Failed'}`);

  } catch (error) {
    console.error('❌ Error updating password:', error);
  } finally {
    await mongoose.connection.close();
    console.log('🔌 Database connection closed');
    process.exit(0);
  }
};

// Run the password update
updatePassword();