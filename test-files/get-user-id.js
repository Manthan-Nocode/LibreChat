const mongoose = require('mongoose');

// Define User schema directly to find users
const userSchema = new mongoose.Schema({
  email: String,
  username: String,
  role: String,
  department: String
}, { collection: 'users' });

const User = mongoose.model('User', userSchema);

async function getUserId() {
  try {
    console.log('Connecting to MongoDB...');
    await mongoose.connect('mongodb://localhost:27017/LibreChat');
    console.log('Connected successfully');

    // List all collections in the database
    console.log('Listing collections...');
    const collections = await mongoose.connection.db.listCollections().toArray();
    console.log('Collections found:', collections.map(c => c.name));

    // Check if users collection exists
    const usersCollection = collections.find(c => c.name === 'users');
    if (!usersCollection) {
      console.log('Users collection not found');
    } else {
      console.log('Users collection found, searching for documents...');

      // Try to find any document in users collection
      const sampleUser = await mongoose.connection.db.collection('users').findOne({});
      if (!sampleUser) {
        console.log('No documents found in users collection');
      } else {
        console.log('Sample user document keys:', Object.keys(sampleUser));
        console.log('Sample user:', JSON.stringify(sampleUser, null, 2));
      }

      // Search for user with the specific email
      const user = await mongoose.connection.db.collection('users').findOne({
        $or: [
          { email: 'manthantiwari@zohomail.in' },
          { username: 'manthantiwari@zohomail.in' },
          { email: 'manth@zohomail.in' },
          { username: 'manth@zohomail.in' }
        ]
      });

      if (user) {
        console.log('User found in raw collection:');
        console.log('ID:', user._id.toString());
        console.log('Email:', user.email);
        console.log('Username:', user.username);
        console.log('Role:', user.role);
        console.log('Department:', user.department || 'Not set');
      } else {
        console.log('User not found in raw collection');
      }
    }

    await mongoose.disconnect();
  } catch (error) {
    console.error('Error:', error.message);
    console.error('Stack:', error.stack);
  }
}

getUserId();