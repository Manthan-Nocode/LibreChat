const mongoose = require('mongoose');

async function updateDepartmentQuota() {
  try {
    console.log('Connecting to MongoDB...');
    await mongoose.connect('mongodb://localhost:27017/LibreChat');
    console.log('Connected successfully');

    // Update specific user quota to be department-level
    const deptUpdate = await mongoose.connection.db.collection('universityquotas').updateOne(
      { userId: '68a9a5fb75c174d3a3d4c358' },
      {
        $set: {
          level: 'department',
          department: 'Computer Science',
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
        }
      }
    );

    console.log(`Department quota updated: ${deptUpdate.modifiedCount} records`);

    // Verify the updates
    console.log('\n=== Verifying quota data ===');
    const allQuotas = await mongoose.connection.db.collection('universityquotas').find({}).toArray();

    let universityCount = 0;
    let departmentCount = 0;
    let userCount = 0;

    allQuotas.forEach(quota => {
      console.log(`Quota level: ${quota.level}, Department: ${quota.department || 'N/A'}, User: ${quota.userId || 'N/A'}`);

      if (quota.level === 'university') universityCount++;
      else if (quota.level === 'department') departmentCount++;
      else if (quota.level === 'user') userCount++;
    });

    console.log(`\nSummary:`);
    console.log(`University quotas: ${universityCount}`);
    console.log(`Department quotas: ${departmentCount}`);
    console.log(`User quotas: ${userCount}`);
    console.log(`Total quotas: ${allQuotas.length}`);

    await mongoose.disconnect();
    console.log('\nDisconnected from MongoDB');
    console.log('✅ Department quota update completed');

  } catch (error) {
    console.error('Error:', error.message);
    console.error('Stack:', error.stack);
  }
}

updateDepartmentQuota();