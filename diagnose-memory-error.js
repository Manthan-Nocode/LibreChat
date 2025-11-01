// Test Memory System with Actual API Call
const axios = require('axios');

async function testMemorySystem() {
    console.log('\n🔍 DIAGNOSING MEMORY SYSTEM ERROR\n');
    console.log('='.repeat(60));
    
    const baseUrl = 'http://localhost:3080';
    
    // Test 1: Check health
    console.log('\n[1] Testing backend health...');
    try {
        const health = await axios.get(`${baseUrl}/api/health`);
        console.log('✅ Backend responding:', health.status);
    } catch (err) {
        console.log('❌ Backend not responding:', err.message);
        return;
    }
    
    // Test 2: Check config endpoint
    console.log('\n[2] Testing config endpoint...');
    try {
        const config = await axios.get(`${baseUrl}/api/config`);
        console.log('✅ Config endpoint accessible');
        
        if (config.data.interface && config.data.interface.memories !== undefined) {
            console.log('   Memory UI enabled:', config.data.interface.memories);
        }
        
        if (config.data.permissions && config.data.permissions.MEMORIES) {
            console.log('   Memory permissions:', JSON.stringify(config.data.permissions.MEMORIES));
        }
    } catch (err) {
        console.log('⚠️  Config endpoint error:', err.response?.status, err.response?.data || err.message);
    }
    
    // Test 3: Check memories endpoint (without auth - should fail with 401/403)
    console.log('\n[3] Testing memories endpoint...');
    try {
        const memories = await axios.get(`${baseUrl}/api/memories`);
        console.log('✅ Memories endpoint responded:', memories.status);
        console.log('   Data:', memories.data);
    } catch (err) {
        if (err.response) {
            if (err.response.status === 401 || err.response.status === 403) {
                console.log('✅ Memories endpoint exists (auth required as expected)');
                console.log('   Status:', err.response.status);
            } else if (err.response.status === 500) {
                console.log('❌ SERVER ERROR (500)');
                console.log('   Error details:', err.response.data);
                console.log('\n🔍 This might be the issue!');
                console.log('   Check if:');
                console.log('   1. User role has MEMORIES permission');
                console.log('   2. Memory agent configuration is valid');
                console.log('   3. OpenAI API key is set in .env');
            } else {
                console.log('⚠️  Unexpected status:', err.response.status);
                console.log('   Error:', err.response.data);
            }
        } else {
            console.log('❌ Request failed:', err.message);
        }
    }
    
    // Test 4: Check role permissions in database
    console.log('\n[4] Checking role permissions in MongoDB...');
    try {
        const mongoose = require('mongoose');
        require('dotenv').config();
        
        await mongoose.connect(process.env.MONGO_URI);
        
        const Role = mongoose.connection.collection('roles');
        const roles = await Role.find({}).toArray();
        
        console.log(`✅ Found ${roles.length} roles`);
        
        for (const role of roles) {
            if (role.permissions && role.permissions.MEMORIES) {
                console.log(`\n   Role: ${role.name}`);
                console.log(`   MEMORIES.USE: ${role.permissions.MEMORIES.USE}`);
                console.log(`   MEMORIES.CREATE: ${role.permissions.MEMORIES.CREATE}`);
                console.log(`   MEMORIES.READ: ${role.permissions.MEMORIES.READ}`);
            }
        }
        
        await mongoose.connection.close();
        
    } catch (err) {
        console.log('⚠️  Could not check roles:', err.message);
    }
    
    console.log('\n' + '='.repeat(60));
    console.log('\n💡 DIAGNOSIS COMPLETE');
    console.log('\nIf you saw a 500 error above, the memory system');
    console.log('needs permission configuration in your user role.');
    console.log('\n');
}

testMemorySystem().catch(console.error);
