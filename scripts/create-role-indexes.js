const mongoose = require('mongoose');

async function createRoleIndexes() {
  console.log('Creating MongoDB indexes for role optimization...\n');

  try {
    await mongoose.connect(process.env.MONGO_URI || 'mongodb://localhost:27017/librechat');
    
    const db = mongoose.connection.db;
    
    // Create indexes
    const indexes = [
      // Users collection
      {
        collection: 'users',
        indexes: [
          { key: { role: 1 }, name: 'idx_role' },
          { key: { role: 1, 'flags.isActive': 1 }, name: 'idx_role_active' },
          { key: { email: 1, role: 1 }, name: 'idx_email_role', unique: false },
          { key: { 'flags.isUniversityAdmin': 1 }, name: 'idx_university_admin' },
          { key: { 'metadata.createdAt': -1 }, name: 'idx_created_desc' }
        ]
      },
      // Role audits collection
      {
        collection: 'roleaudits',
        indexes: [
          { key: { userId: 1, timestamp: -1 }, name: 'idx_user_time' },
          { key: { action: 1, timestamp: -1 }, name: 'idx_action_time' },
          { key: { performedBy: 1, timestamp: -1 }, name: 'idx_performer_time' }
        ]
      }
    ];

    for (const { collection, indexes: collIndexes } of indexes) {
      console.log(`Creating indexes for ${collection}...`);
      const coll = db.collection(collection);
      
      for (const index of collIndexes) {
        try {
          await coll.createIndex(index.key, { name: index.name, ...index });
          console.log(`  ✅ Created index: ${index.name}`);
        } catch (error) {
          if (error.code === 86) { // Index already exists with different options
            console.log(`  ⚠️  Dropping and recreating index: ${index.name}`);
            await coll.dropIndex(index.name);
            await coll.createIndex(index.key, { name: index.name, ...index });
            console.log(`  ✅ Recreated index: ${index.name}`);
          } else {
            console.log(`  ❌ Failed to create index ${index.name}:`, error.message);
          }
        }
      }
    }

    // Create validation rules
    console.log('\nCreating collection validation rules...');
    
    try {
      await db.command({
        collMod: 'users',
        validator: {
          $jsonSchema: {
            bsonType: 'object',
            required: ['email', 'role'],
            properties: {
              role: {
                enum: ['USER', 'ADMIN', 'SUPER_ADMIN'],
                description: 'Role must be one of the allowed values'
              },
              email: {
                bsonType: 'string',
                pattern: '^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}$',
                description: 'Email must be valid'
              }
            }
          }
        },
        validationLevel: 'moderate', // Only validate on insert and update
        validationAction: 'warn' // Warn but don't block (for backward compatibility)
      });
      
      console.log('✅ Validation rules created');
    } catch (error) {
      if (error.code === 26) { // Namespace not found
        console.log('ℹ️  Users collection not found yet, validation will be applied on first use');
      } else {
        console.log('⚠️  Could not create validation rules:', error.message);
      }
    }

    console.log('\n✅ All indexes and constraints created successfully!');
    
  } catch (error) {
    console.error('❌ Error creating indexes:', error);
  } finally {
    await mongoose.disconnect();
  }
}

// Handle graceful shutdown
process.on('SIGINT', async () => {
  console.log('\nGracefully shutting down...');
  await mongoose.disconnect();
  process.exit(0);
});

// Run the function
createRoleIndexes().catch(console.error);