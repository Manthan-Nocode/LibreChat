const express = require('express');
const cors = require('cors');
const Docker = require('dockerode');
const cron = require('node-cron');
const axios = require('axios');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');

const app = express();
const docker = new Docker();

// Security middleware
app.use(helmet());
app.use(cors());
app.use(express.json());

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100 // limit each IP to 100 requests per windowMs
});
app.use(limiter);

const PORT = process.env.PORT || 4000;
const MANAGEMENT_SECRET = process.env.MANAGEMENT_SECRET || 'your-secret-key-here';

// University configuration
const UNIVERSITIES = {
  harvard: {
    name: 'Harvard University',
    containers: ['librechat-harvard', 'harvard-mongo', 'harvard-redis', 'harvard-rag'],
    ports: { librechat: 3001, rag: 3011 },
    domain: 'harvard.yourdomain.com'
  },
  mit: {
    name: 'MIT',
    containers: ['librechat-mit', 'mit-mongo', 'mit-redis', 'mit-rag'],
    ports: { librechat: 3002, rag: 3012 },
    domain: 'mit.yourdomain.com'
  },
  stanford: {
    name: 'Stanford University',
    containers: ['librechat-stanford', 'stanford-mongo', 'stanford-redis', 'stanford-rag'],
    ports: { librechat: 3003, rag: 3013 },
    domain: 'stanford.yourdomain.com'
  }
};

// Authentication middleware
const authenticate = (req, res, next) => {
  const token = req.header('Authorization')?.replace('Bearer ', '');
  
  if (!token) {
    return res.status(401).json({ error: 'Access denied. No token provided.' });
  }
  
  try {
    const decoded = jwt.verify(token, MANAGEMENT_SECRET);
    req.user = decoded;
    next();
  } catch (error) {
    res.status(400).json({ error: 'Invalid token.' });
  }
};

// Login endpoint
app.post('/auth/login', async (req, res) => {
  const { username, password } = req.body;
  
  // In production, validate against database
  if (username === 'admin' && password === 'management-password') {
    const token = jwt.sign({ username }, MANAGEMENT_SECRET, {
      expiresIn: '24h',
      algorithm: 'HS256',
    });
    res.json({ token, message: 'Authentication successful' });
  } else {
    res.status(401).json({ error: 'Invalid credentials' });
  }
});

// Get all university statuses
app.get('/api/universities', authenticate, async (req, res) => {
  try {
    const statuses = {};
    
    for (const [id, config] of Object.entries(UNIVERSITIES)) {
      const containerStatuses = {};
      
      for (const containerName of config.containers) {
        try {
          const container = docker.getContainer(containerName);
          const info = await container.inspect();
          containerStatuses[containerName] = {
            status: info.State.Status,
            running: info.State.Running,
            health: info.State.Health?.Status || 'unknown'
          };
        } catch (error) {
          containerStatuses[containerName] = {
            status: 'not-found',
            running: false,
            health: 'unhealthy'
          };
        }
      }
      
      // Check LibreChat API health
      let apiHealth = 'unhealthy';
      try {
        const response = await axios.get(`http://localhost:${config.ports.librechat}/api/health`, {
          timeout: 5000
        });
        apiHealth = response.status === 200 ? 'healthy' : 'unhealthy';
      } catch (error) {
        apiHealth = 'unhealthy';
      }
      
      statuses[id] = {
        ...config,
        containers: containerStatuses,
        apiHealth,
        lastChecked: new Date().toISOString()
      };
    }
    
    res.json(statuses);
  } catch (error) {
    res.status(500).json({ error: 'Failed to get university statuses', details: error.message });
  }
});

// Start university services
app.post('/api/universities/:id/start', authenticate, async (req, res) => {
  const { id } = req.params;
  const university = UNIVERSITIES[id];
  
  if (!university) {
    return res.status(404).json({ error: 'University not found' });
  }
  
  try {
    const results = [];
    
    for (const containerName of university.containers) {
      try {
        const container = docker.getContainer(containerName);
        await container.start();
        results.push({ container: containerName, status: 'started' });
      } catch (error) {
        results.push({ container: containerName, status: 'failed', error: error.message });
      }
    }
    
    res.json({ 
      university: university.name, 
      results,
      message: `Started services for ${university.name}` 
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to start university services', details: error.message });
  }
});

// Stop university services
app.post('/api/universities/:id/stop', authenticate, async (req, res) => {
  const { id } = req.params;
  const university = UNIVERSITIES[id];
  
  if (!university) {
    return res.status(404).json({ error: 'University not found' });
  }
  
  try {
    const results = [];
    
    // Stop in reverse order (LibreChat first, then dependencies)
    const reversedContainers = [...university.containers].reverse();
    
    for (const containerName of reversedContainers) {
      try {
        const container = docker.getContainer(containerName);
        await container.stop();
        results.push({ container: containerName, status: 'stopped' });
      } catch (error) {
        results.push({ container: containerName, status: 'failed', error: error.message });
      }
    }
    
    res.json({ 
      university: university.name, 
      results,
      message: `Stopped services for ${university.name}` 
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to stop university services', details: error.message });
  }
});

// Restart university services
app.post('/api/universities/:id/restart', authenticate, async (req, res) => {
  const { id } = req.params;
  const university = UNIVERSITIES[id];
  
  if (!university) {
    return res.status(404).json({ error: 'University not found' });
  }
  
  try {
    // Stop first
    const stopResults = [];
    const reversedContainers = [...university.containers].reverse();
    
    for (const containerName of reversedContainers) {
      try {
        const container = docker.getContainer(containerName);
        await container.restart();
        stopResults.push({ container: containerName, status: 'restarted' });
      } catch (error) {
        stopResults.push({ container: containerName, status: 'failed', error: error.message });
      }
    }
    
    res.json({ 
      university: university.name, 
      results: stopResults,
      message: `Restarted services for ${university.name}` 
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to restart university services', details: error.message });
  }
});

// Get university logs
app.get('/api/universities/:id/logs', authenticate, async (req, res) => {
  const { id } = req.params;
  const { container, lines = 100 } = req.query;
  const university = UNIVERSITIES[id];
  
  if (!university) {
    return res.status(404).json({ error: 'University not found' });
  }
  
  const containerName = container || `librechat-${id}`;
  
  if (!university.containers.includes(containerName)) {
    return res.status(400).json({ error: 'Invalid container name' });
  }
  
  try {
    const dockerContainer = docker.getContainer(containerName);
    const logs = await dockerContainer.logs({
      stdout: true,
      stderr: true,
      tail: parseInt(lines),
      timestamps: true
    });
    
    res.json({
      container: containerName,
      logs: logs.toString()
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to get logs', details: error.message });
  }
});

// Deploy new university (add to docker-compose and start)
app.post('/api/universities', authenticate, async (req, res) => {
  const { id, name, domain } = req.body;
  
  if (!id || !name) {
    return res.status(400).json({ error: 'University ID and name are required' });
  }
  
  if (UNIVERSITIES[id]) {
    return res.status(400).json({ error: 'University already exists' });
  }
  
  // This would need to modify docker-compose.yml and restart the stack
  // For now, return a placeholder response
  res.json({ 
    message: 'University deployment initiated',
    id,
    name,
    note: 'Manual docker-compose.yml update required'
  });
});

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({ 
    status: 'healthy',
    timestamp: new Date().toISOString(),
    managedUniversities: Object.keys(UNIVERSITIES)
  });
});

// System overview
app.get('/api/system', authenticate, async (req, res) => {
  try {
    const containers = await docker.listContainers({ all: true });
    const librechatContainers = containers.filter(c => 
      c.Names.some(name => name.includes('librechat') || name.includes('harvard') || name.includes('mit') || name.includes('stanford'))
    );
    
    res.json({
      totalContainers: librechatContainers.length,
      runningContainers: librechatContainers.filter(c => c.State === 'running').length,
      universities: Object.keys(UNIVERSITIES),
      containers: librechatContainers.map(c => ({
        id: c.Id.substring(0, 12),
        names: c.Names,
        status: c.State,
        ports: c.Ports
      }))
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to get system info', details: error.message });
  }
});

// Scheduled health checks every 5 minutes
cron.schedule('*/5 * * * *', async () => {
  console.log('Running scheduled health checks...');
  
  for (const [id, config] of Object.entries(UNIVERSITIES)) {
    try {
      const response = await axios.get(`http://localhost:${config.ports.librechat}/api/health`, {
        timeout: 5000
      });
      
      if (response.status !== 200) {
        console.warn(`Health check failed for ${config.name} (${id})`);
        // Could trigger alerts or automatic restarts here
      } else {
        console.log(`✓ ${config.name} healthy`);
      }
    } catch (error) {
      console.error(`Health check failed for ${config.name} (${id}):`, error.message);
      // Could trigger automatic restart or alerts here
    }
  }
});

// Start server
app.listen(PORT, () => {
  console.log('🏛️  LibreChat Multi-University Management API');
  console.log(`🔗 Server running on http://localhost:${PORT}`);
  console.log('🎓 Managing universities:', Object.keys(UNIVERSITIES).join(', '));
  console.log('');
  console.log('Available endpoints:');
  console.log('  POST /auth/login - Authenticate');
  console.log('  GET  /api/universities - List all university statuses');
  console.log('  POST /api/universities/:id/start - Start university services');
  console.log('  POST /api/universities/:id/stop - Stop university services');
  console.log('  POST /api/universities/:id/restart - Restart university services');
  console.log('  GET  /api/universities/:id/logs - Get university logs');
  console.log('  GET  /health - Health check');
  console.log('  GET  /api/system - System overview');
  console.log('');
});

module.exports = app;