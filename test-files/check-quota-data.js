const mongoose = require('mongoose');

async function checkQuotaData() {
  try {
    console.log('Connecting to MongoDB...');
    await mongoose.connect('mongodb://localhost:27017/LibreChat');
    console.log('Connected successfully');

    // Check if UniversityQuota collection exists and has documents
    const collections = await mongoose.connection.db.listCollections().toArray();
    console.log('Collections found:', collections.map(c => c.name));

    const quotaCollection = collections.find(c => c.name === 'universityquotas');
    if (!quotaCollection) {
      console.log('UniversityQuotas collection not found');
      await mongoose.disconnect();
      return;
    }

    console.log('UniversityQuotas collection found');

    // Check university quotas
    const quotas = await mongoose.connection.db.collection('universityquotas').find({}).toArray();
    console.log('University Quotas found:', quotas.length);
    quotas.forEach(q => {
      console.log(`- ${q.level} | Dept: ${q.department || 'N/A'} | User: ${q.userId || 'N/A'} | Active: ${q.isActive}`);
    });

    await mongoose.disconnect();
    console.log('Disconnected from MongoDB');
  } catch (error) {
    console.error('Error:', error.message);
  }
}

checkQuotaData();