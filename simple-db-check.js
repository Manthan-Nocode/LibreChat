require('dotenv').config();
const mongoose = require('mongoose');

async function checkBudgetAndCompliance() {
  try {
    // Connect to MongoDB directly
    await mongoose.connect(process.env.MONGO_URI || 'mongodb://localhost:27017/LibreChat', {
      bufferCommands: false,
    });
    console.log('Connected to MongoDB');

    // Get collections directly
    const db = mongoose.connection.db;
    
    // Check usage collection
    const usageCollection = db.collection('universityusages');
    const usageCount = await usageCollection.countDocuments();
    console.log(`\n📊 Usage Records: ${usageCount} total`);
    
    if (usageCount > 0) {
      const recentUsage = await usageCollection.find({}).sort({ createdAt: -1 }).limit(10).toArray();
      console.log('Recent usage records:');
      recentUsage.forEach((record, index) => {
        console.log(`  ${index + 1}. User: ${record.userId}, Model: ${record.modelName || 'Unknown'}, Cost: $${record.cost || 0}, Date: ${record.createdAt}`);
      });
    }

    // Check budget collection
    const budgetCollection = db.collection('universitybudgets');
    const budgetCount = await budgetCollection.countDocuments();
    console.log(`\n💰 Budget Records: ${budgetCount} total`);
    
    if (budgetCount > 0) {
      const recentBudgets = await budgetCollection.find({}).sort({ createdAt: -1 }).limit(5).toArray();
      console.log('Recent budget records:');
      recentBudgets.forEach((budget, index) => {
        console.log(`  ${index + 1}. Dept: ${budget.departmentId}, Allocated: $${budget.totalAllocated}, Used: $${budget.totalUsed}`);
      });
    }

    // Check users collection  
    const usersCollection = db.collection('users');
    const user = await usersCollection.findOne({ email: 'manthantiwari@zohomail.in' });
    
    if (user) {
      console.log(`\n👤 User Found: ${user.email}`);
      console.log(`   ID: ${user._id}`);
      console.log(`   Role: ${user.role || 'No role set'}`);
      console.log(`   Department: ${user.departmentId || 'No department'}`);
      console.log(`   Balance: $${user.balance || 0}`);
      
      // Check user's usage
      const userUsage = await usageCollection.find({ userId: user._id }).sort({ createdAt: -1 }).limit(10).toArray();
      console.log(`   Usage Records: ${userUsage.length}`);
      userUsage.forEach((usage, index) => {
        console.log(`     ${index + 1}. Model: ${usage.modelName || 'Unknown'}, Cost: $${usage.cost || 0}, Date: ${usage.createdAt}`);
      });
    } else {
      console.log('\n❌ User not found in database');
    }

    // Check conversations for recent activity
    const convosCollection = db.collection('conversations');
    const recentConvos = await convosCollection.find({ user: user?._id }).sort({ createdAt: -1 }).limit(3).toArray();
    console.log(`\n💬 Recent Conversations: ${recentConvos.length}`);
    recentConvos.forEach((convo, index) => {
      console.log(`  ${index + 1}. ID: ${convo._id}, Title: ${convo.title || 'Untitled'}, Date: ${convo.createdAt}`);
    });

    // Check messages for recent AI calls
    const messagesCollection = db.collection('messages');
    const recentMessages = await messagesCollection.find({ 
      user: user?._id,
      isCreatedByUser: false // AI responses
    }).sort({ createdAt: -1 }).limit(5).toArray();
    
    console.log(`\n🤖 Recent AI Messages: ${recentMessages.length}`);
    recentMessages.forEach((msg, index) => {
      console.log(`  ${index + 1}. Convo: ${msg.conversationId}, Model: ${msg.model || 'Unknown'}, Date: ${msg.createdAt}`);
    });

    await mongoose.disconnect();
    console.log('\n✅ Database check complete');
    
  } catch (error) {
    console.error('❌ Error:', error.message);
  }
  process.exit(0);
}

checkBudgetAndCompliance();