const path = require('path');
const mongoose = require('mongoose');
require('module-alias')({ base: path.resolve(__dirname, '..', 'api') });
const { silentExit } = require('./helpers');
const { User } = require('@librechat/data-schemas').createModels(mongoose);
const { SystemRoles } = require('librechat-data-provider');
const connect = require('./connect');

(async () => {
  await connect();

  console.purple('-----------------------------');
  console.purple('Make User Admin');
  console.purple('-----------------------------');

  // Your email address
  const email = 'manthantiwari@zohomail.in';
  
  try {
    const user = await User.findOne({ email });
    
    if (!user) {
      console.red(`Error: User with email ${email} not found!`);
      silentExit(1);
    }

    console.orange(`Found user: ${user.name} (${user.email})`);
    console.orange(`Current role: ${user.role || 'USER'}`);

    // Update user role to ADMIN
    const result = await User.updateOne(
      { email }, 
      { $set: { role: SystemRoles.ADMIN } }
    );

    if (result.modifiedCount > 0) {
      console.green(`✅ Success! ${user.name} is now an ADMIN`);
      
      // Verify the change
      const updatedUser = await User.findOne({ email });
      console.green(`New role: ${updatedUser.role}`);
    } else {
      console.yellow('No changes made (user might already be admin)');
    }

  } catch (error) {
    console.red('Error: ' + error.message);
    silentExit(1);
  }

  silentExit(0);
})();

process.on('uncaughtException', (err) => {
  if (!err.message.includes('fetch failed')) {
    console.error('There was an uncaught error:');
    console.error(err);
  }

  if (!err.message.includes('fetch failed')) {
    process.exit(1);
  }
});