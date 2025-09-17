const mongoose = require('mongoose');

async function checkQuotaStructure() {
  try {
    console.log('Connecting to MongoDB...');
    await mongoose.connect('mongodb://localhost:27017/LibreChat');
    console.log('Connected successfully');

    // Get raw quota data to check structure
    const rawQuotas = await mongoose.connection.db.collection('universityquotas').find({}).toArray();

    console.log('Raw Quota Data Structure:');
    rawQuotas.forEach((quota, index) => {
      console.log(`\nQuota ${index + 1}:`);
      console.log('All fields:', Object.keys(quota));
      console.log('Raw data:', JSON.stringify(quota, null, 2));
    });

    // Check if we need to create proper quota entries
    console.log('\n=== Checking if quota entries need to be updated ===');

    // Create university-level quota if missing
    const universityQuota = await mongoose.connection.db.collection('universityquotas').findOne({
      level: 'university'
    });

    if (!universityQuota) {
      console.log('Creating university-level quota...');
      await mongoose.connection.db.collection('universityquotas').insertOne({
        level: 'university',
        isActive: true,
        monthlyQuotas: {
          premium: { allocated: 10000, used: 0, remaining: 10000 },
          tokens: { allocated: 1000000, used: 0, remaining: 1000000 },
          requests: { allocated: 10000, used: 0, remaining: 10000 }
        },
        dailyLimits: {
          premium: { allocated: 500, used: 0, remaining: 500 },
          tokens: { allocated: 50000, used: 0, remaining: 50000 },
          requests: { allocated: 500, used: 0, remaining: 500 }
        },
        alerts: {
          enabled: true,
          thresholds: {
            premium: 80,
            tokens: 80,
            requests: 80
          },
          email: true,
          webhook: false
        },
        lastUpdated: new Date()
      });
      console.log('University quota created');
    }

    // Create department-level quota for Computer Science if missing
    const deptQuota = await mongoose.connection.db.collection('universityquotas').findOne({
      level: 'department',
      department: 'Computer Science'
    });

    if (!deptQuota) {
      console.log('Creating Computer Science department quota...');
      await mongoose.connection.db.collection('universityquotas').insertOne({
        level: 'department',
        department: 'Computer Science',
        isActive: true,
        userRole: 'FACULTY',
        monthlyQuotas: {
          premium: { allocated: 5000, used: 0, remaining: 5000 },
          tokens: { allocated: 500000, used: 0, remaining: 500000 },
          requests: { allocated: 5000, used: 0, remaining: 5000 }
        },
        dailyLimits: {
          premium: { allocated: 250, used: 0, remaining: 250 },
          tokens: { allocated: 25000, used: 0, remaining: 25000 },
          requests: { allocated: 250, used: 0, remaining: 250 }
        },
        alerts: {
          enabled: true,
          thresholds: {
            premium: 80,
            tokens: 80,
            requests: 80
          },
          email: true,
          webhook: false
        },
        lastUpdated: new Date()
      });
      console.log('Department quota created');
    }

    // Update existing user quota with proper level field
    const userQuotaUpdate = await mongoose.connection.db.collection('universityquotas').updateOne(
      { userId: '68a7b61db07fe80391469c47' },
      {
        $set: {
          level: 'user',
          department: 'General',
          userRole: 'ADMIN',
          isActive: true,
          monthlyQuotas: {
            premium: { allocated: 1000, used: 0, remaining: 1000 },
            tokens: { allocated: 100000, used: 0, remaining: 100000 },
            requests: { allocated: 1000, used: 0, remaining: 1000 }
          },
          dailyLimits: {
            premium: { allocated: 50, used: 0, remaining: 50 },
            tokens: { allocated: 5000, used: 0, remaining: 5000 },
            requests: { allocated: 50, used: 0, remaining: 50 }
          },
          alerts: {
            enabled: true,
            thresholds: {
              premium: 80,
              tokens: 80,
              requests: 80
            },
            email: true,
            webhook: false
          },
          lastUpdated: new Date()
        }
      }
    );

    console.log('User quota updated:', userQuotaUpdate.modifiedCount > 0 ? 'Updated' : 'No changes needed');

    await mongoose.disconnect();
    console.log('\nDisconnected from MongoDB');
    console.log('✅ Quota structure check completed');

  } catch (error) {
    console.error('Error:', error.message);
    console.error('Stack:', error.stack);
  }
}

checkQuotaStructure();