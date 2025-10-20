// Test Google Vertex AI Embeddings for UNIAI RAG MVP
const { VertexAI } = require('@google-cloud/vertexai');
const path = require('path');

async function testVertexAIEmbeddings() {
    console.log('🚀 Testing Google Vertex AI Embeddings...\n');

    try {
        // Initialize Vertex AI with service account
        const vertexAI = new VertexAI({
            project: 'gen-lang-client-0972318428',
            location: 'us-central1'
        });

        // Set up authentication
        process.env.GOOGLE_APPLICATION_CREDENTIALS = path.join(__dirname, '..', 'uniai-rag-key.json');
        
        console.log('✅ Vertex AI client initialized');

        // Get the text embedding model
        const model = vertexAI.getGenerativeModel({
            model: 'text-embedding-004'
        });

        console.log('✅ Embedding model loaded: text-embedding-004');

        // Test documents for embedding
        const testDocuments = [
            "LibreChat is an open-source AI chat platform that supports multiple AI models.",
            "This document contains information about university policies and procedures.",
            "Python is a high-level programming language known for its simplicity and readability.",
            "The enterprise RAG system uses vector embeddings to enable semantic search."
        ];

        console.log('🧪 Testing embedding generation...\n');

        // Simple test with one document first
        const testText = testDocuments[0];
        console.log(`Testing: "${testText}"`);
        
        const startTime = Date.now();
        
        try {
            // Try the embedContent method first
            const result = await model.embedContent({
                content: [{
                    role: 'user',
                    parts: [{text: testText}]
                }]
            });
            
            console.log('✅ embedContent method worked!');
            console.log('Result structure:', Object.keys(result));
            
        } catch (embedError) {
            console.log('❌ embedContent failed, trying generateContent...');
            
            // Try alternative method
            const result = await model.generateContent({
                contents: [{
                    role: 'user', 
                    parts: [{text: testText}]
                }]
            });
            
            console.log('✅ generateContent method worked!');
            console.log('Result structure:', Object.keys(result));
        }
        
        const endTime = Date.now();
        console.log(`⏱️  Time: ${endTime - startTime}ms`);

        return true;

    } catch (error) {
        console.error('❌ Error testing Vertex AI embeddings:', error.message);
        console.error('Full error:', error);
        console.error('\n🔧 Troubleshooting:');
        console.error('  1. Check if service account key exists');
        console.error('  2. Verify IAM permissions');
        console.error('  3. Ensure Vertex AI API is enabled');
        console.error('  4. Check project billing status');
        return false;
    }
            
            console.log(`  ✅ Success!`);
            console.log(`  📏 Dimensions: ${embedding.length}`);
            console.log(`  ⏱️  Time: ${endTime - startTime}ms`);
            console.log(`  💰 Est. Cost: ~$${(text.length * 0.0001 / 1000).toFixed(6)}`);
            console.log(`  🔢 First 5 values: [${embedding.slice(0, 5).map(v => v.toFixed(4)).join(', ')}]`);
            console.log('');
        }

}

// Run the test
if (require.main === module) {
    testVertexAIEmbeddings()
        .then(success => {
            process.exit(success ? 0 : 1);
        })
        .catch(error => {
            console.error('Fatal error:', error);
            process.exit(1);
        });
}

module.exports = { testVertexAIEmbeddings };