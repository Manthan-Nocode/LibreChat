const mongoose = require('mongoose');

async function fixQuotaLevels() {
  try {
    console.log('Connecting to MongoDB...');
    await mongoose.connect('mongodb://localhost:27017/LibreChat');
    console.log('Connected successfully');

    // Update existing user quotas to add level field
    console.log('=== Updating existing user quotas ===');

    const userQuotas = await mongoose.connection.db.collection('universityquotas').find({
      userId: { $exists: true, $ne: null }
    }).toArray();

    for (const quota of userQuotas) {
      console.log(`Updating user quota for userId: ${quota.userId}`);
      await mongoose.connection.db.collection('universityquotas').updateOne(
        { _id: quota._id },
        {
          $set: {
            level: 'user'
          }
        }
      );
    }

    console.log(`Updated ${userQuotas.length} user quotas`);

    // Check and create university quota if needed
    const universityQuota = await mongoose.connection.db.collection('universityquotas').findOne({
      level: 'university'
    });

    if (!universityQuota) {
      console.log('Creating university-level quota...');
      await mongoose.connection.db.collection('universityquotas').insertOne({
        level: 'university',
        department: null,
        userId: null,
        userRole: 'SUPER_ADMIN',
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
            warning: 80,
            critical: 95
          },
          email: true,
          webhook: false
        },
        lastUpdated: new Date()
      });
      console.log('University quota created');
    }

    // Check and create department quotas for all departments
    const departments = await mongoose.connection.db.collection('departments').find({}).toArray();

    for (const dept of departments) {
      const deptQuota = await mongoose.connection.db.collection('universityquotas').findOne({
        level: 'department',
        department: dept.name
      });

      if (!deptQuota) {
        console.log(`Creating ${dept.name} department quota...`);
        await mongoose.connection.db.collection('universityquotas').insertOne({
          level: 'department',
          department: dept.name,
          userId: null,
          userRole: 'FACULTY',
          isActive: true,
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
              warning: 80,
              critical: 95
            },
            email: true,
            webhook: false
          },
          lastUpdated: new Date()
        });
        console.log(`${dept.name} department quota created`);
      }
    }

    // Verify the updates
    console.log('\n=== Verifying quota data ===');
    const allQuotas = await mongoose.connection.db.collection('universityquotas').find({}).toArray();

    let universityCount = 0;
    let departmentCount = 0;
    let userCount = 0;

    allQuotas.forEach(quota => {
      if (quota.level === 'university') universityCount++;
      else if (quota.level === 'department') departmentCount++;
      else if (quota.level === 'user') userCount++;
    });

    console.log(`University quotas: ${universityCount}`);
    console.log(`Department quotas: ${departmentCount}`);
    console.log(`User quotas: ${userCount}`);
    console.log(`Total quotas: ${allQuotas.length}`);

    await mongoose.disconnect();
    console.log('\nDisconnected from MongoDB');
    console.log('✅ Quota levels fix completed');

  } catch (error) {
    console.error('Error:', error.message);
    console.error('Stack:', error.stack);
  }
}

fixQuotaLevels();