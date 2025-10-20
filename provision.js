#!/usr/bin/env node

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

class UniversityProvisioner {
  constructor() {
    this.baseDir = process.cwd();
    this.composeFile = 'deploy-multi-university.yml';
    this.nginxConfig = 'nginx-university.conf';
  }

  // Generate new university configuration
  generateUniversityConfig(universityId, universityName, port, ragPort, domain) {
    const config = {
      services: {},
      volumes: {},
      networks: {}
    };

    // Create network
    config.networks[`uni-${universityId}`] = { driver: 'bridge' };

    // Create volumes
    config.volumes[`${universityId}-db`] = null;
    config.volumes[`${universityId}-redis`] = null;
    config.volumes[`${universityId}-uploads`] = null;
    config.volumes[`${universityId}-logs`] = null;

    // LibreChat service
    config.services[`librechat-${universityId}`] = {
      image: 'librechat/librechat:latest',
      container_name: `librechat-${universityId}`,
      ports: [`${port}:3080`],
      environment: [
        'HOST=0.0.0.0',
        'PORT=3080',
        `MONGO_URI=mongodb://${universityId}-mongo:27017/${universityId}-librechat`,
        `REDIS_URI=redis://${universityId}-redis:6379`,
        `RAG_API_URL=http://${universityId}-rag:3081`,
        `UNIVERSITY_ID=${universityId}`,
        `UNIVERSITY_NAME=${universityName}`,
        `DOMAIN=${domain}`,
        'OPENROUTER_API_KEY=${OPENROUTER_API_KEY}',
        'GOOGLE_APPLICATION_CREDENTIALS=/app/service-account-key.json'
      ],
      volumes: [
        `${universityId}-uploads:/app/client/public/images`,
        `${universityId}-logs:/app/logs`,
        './vertex-ai-test/service-account-key.json:/app/service-account-key.json:ro'
      ],
      depends_on: [`${universityId}-mongo`, `${universityId}-redis`, `${universityId}-rag`],
      networks: [`uni-${universityId}`],
      restart: 'unless-stopped'
    };

    // MongoDB service
    config.services[`${universityId}-mongo`] = {
      image: 'mongo:6.0',
      container_name: `${universityId}-mongo`,
      environment: [`MONGO_INITDB_DATABASE=${universityId}-librechat`],
      volumes: [`${universityId}-db:/data/db`],
      networks: [`uni-${universityId}`],
      restart: 'unless-stopped'
    };

    // Redis service
    config.services[`${universityId}-redis`] = {
      image: 'redis:7-alpine',
      container_name: `${universityId}-redis`,
      volumes: [`${universityId}-redis:/data`],
      networks: [`uni-${universityId}`],
      restart: 'unless-stopped'
    };

    // RAG service
    config.services[`${universityId}-rag`] = {
      build: './vertex-ai-test',
      container_name: `${universityId}-rag`,
      ports: [`${ragPort}:3081`],
      environment: [
        'GOOGLE_APPLICATION_CREDENTIALS=/app/service-account-key.json',
        'SUPABASE_URL=${SUPABASE_URL}',
        'SUPABASE_ANON_KEY=${SUPABASE_ANON_KEY}',
        `UNIVERSITY_ID=${universityId}`
      ],
      volumes: ['./vertex-ai-test/service-account-key.json:/app/service-account-key.json:ro'],
      networks: [`uni-${universityId}`],
      restart: 'unless-stopped'
    };

    return config;
  }

  // Add new university to docker-compose
  addUniversity(universityId, universityName, domain = null) {
    console.log(`🎓 Adding new university: ${universityName} (${universityId})`);

    // Calculate next available ports
    const existingPorts = this.getExistingPorts();
    const port = Math.max(...existingPorts.librechat) + 1;
    const ragPort = Math.max(...existingPorts.rag) + 1;
    const finalDomain = domain || `${universityId}.yourdomain.com`;

    console.log(`📡 Assigned ports: LibreChat=${port}, RAG=${ragPort}`);
    console.log(`🌐 Domain: ${finalDomain}`);

    // Generate configuration
    const config = this.generateUniversityConfig(universityId, universityName, port, ragPort, finalDomain);

    // Read existing docker-compose file
    const composeContent = fs.readFileSync(this.composeFile, 'utf8');
    const lines = composeContent.split('\n');

    // Find insertion points
    const volumesIndex = lines.findIndex(line => line.startsWith('volumes:'));
    const networksIndex = lines.findIndex(line => line.startsWith('networks:'));
    const servicesIndex = lines.findIndex(line => line.startsWith('services:'));

    // Insert volumes
    Object.keys(config.volumes).forEach(volumeName => {
      const insertIndex = networksIndex;
      lines.splice(insertIndex, 0, `  ${volumeName}:`);
    });

    // Insert networks  
    Object.keys(config.networks).forEach(networkName => {
      lines.push(`  ${networkName}:`);
      lines.push(`    driver: bridge`);
    });

    // Insert services (before nginx-proxy)
    const proxyIndex = lines.findIndex(line => line.includes('nginx-proxy:'));
    let insertIndex = proxyIndex;

    Object.entries(config.services).forEach(([serviceName, serviceConfig]) => {
      lines.splice(insertIndex++, 0, `  ${serviceName}:`);
      lines.splice(insertIndex++, 0, `    image: ${serviceConfig.image || 'N/A'}`);
      if (serviceConfig.build) {
        lines.splice(insertIndex++, 0, `    build: ${serviceConfig.build}`);
      }
      lines.splice(insertIndex++, 0, `    container_name: ${serviceConfig.container_name}`);
      
      if (serviceConfig.ports) {
        lines.splice(insertIndex++, 0, `    ports:`);
        serviceConfig.ports.forEach(port => {
          lines.splice(insertIndex++, 0, `      - "${port}"`);
        });
      }
      
      lines.splice(insertIndex++, 0, `    environment:`);
      serviceConfig.environment.forEach(env => {
        lines.splice(insertIndex++, 0, `      - ${env}`);
      });
      
      if (serviceConfig.volumes) {
        lines.splice(insertIndex++, 0, `    volumes:`);
        serviceConfig.volumes.forEach(vol => {
          lines.splice(insertIndex++, 0, `      - ${vol}`);
        });
      }
      
      if (serviceConfig.depends_on) {
        lines.splice(insertIndex++, 0, `    depends_on:`);
        serviceConfig.depends_on.forEach(dep => {
          lines.splice(insertIndex++, 0, `      - ${dep}`);
        });
      }
      
      lines.splice(insertIndex++, 0, `    networks:`);
      serviceConfig.networks.forEach(net => {
        lines.splice(insertIndex++, 0, `      - ${net}`);
      });
      
      lines.splice(insertIndex++, 0, `    restart: ${serviceConfig.restart}`);
      lines.splice(insertIndex++, 0, ``); // Empty line
    });

    // Write updated docker-compose file
    fs.writeFileSync(this.composeFile, lines.join('\n'));

    // Update nginx configuration
    this.addNginxConfig(universityId, universityName, finalDomain);

    // Update management API configuration
    this.addToManagementAPI(universityId, universityName, port, ragPort, finalDomain);

    console.log(`✅ University ${universityName} added successfully!`);
    console.log(`🚀 Run: docker-compose -f ${this.composeFile} up -d`);
    console.log(`🌍 Access: http://${finalDomain} or http://localhost:${port}`);

    return { universityId, universityName, port, ragPort, domain: finalDomain };
  }

  // Get existing ports to avoid conflicts
  getExistingPorts() {
    const composeContent = fs.readFileSync(this.composeFile, 'utf8');
    const librechatPorts = [];
    const ragPorts = [];

    // Extract ports from compose file
    const portRegex = /- "(\d+):3080"/g;
    const ragPortRegex = /- "(\d+):3081"/g;

    let match;
    while ((match = portRegex.exec(composeContent)) !== null) {
      librechatPorts.push(parseInt(match[1]));
    }

    while ((match = ragPortRegex.exec(composeContent)) !== null) {
      ragPorts.push(parseInt(match[1]));
    }

    return {
      librechat: librechatPorts.length ? librechatPorts : [3000],
      rag: ragPorts.length ? ragPorts : [3010]
    };
  }

  // Add nginx configuration for new university
  addNginxConfig(universityId, universityName, domain) {
    const nginxContent = fs.readFileSync(this.nginxConfig, 'utf8');
    const lines = nginxContent.split('\n');

    // Find where to insert new server block (before default server)
    const defaultServerIndex = lines.findIndex(line => line.includes('listen 80 default_server'));

    const newServerBlock = [
      `    # ${universityName}`,
      `    server {`,
      `        listen 80;`,
      `        server_name ${domain} ${universityId}.localhost;`,
      `        `,
      `        location / {`,
      `            proxy_pass http://${universityId};`,
      `            proxy_set_header Host $host;`,
      `            proxy_set_header X-Real-IP $remote_addr;`,
      `            proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;`,
      `            proxy_set_header X-Forwarded-Proto $scheme;`,
      `            proxy_set_header X-University-ID ${universityId};`,
      `            `,
      `            # WebSocket support`,
      `            proxy_http_version 1.1;`,
      `            proxy_set_header Upgrade $http_upgrade;`,
      `            proxy_set_header Connection "upgrade";`,
      `        }`,
      `    }`,
      ``
    ];

    // Also add upstream
    const upstreamIndex = lines.findIndex(line => line.includes('upstream stanford'));
    const upstreamBlock = [
      `    upstream ${universityId} {`,
      `        server librechat-${universityId}:3080;`,
      `    }`,
      `    `
    ];

    lines.splice(upstreamIndex + 3, 0, ...upstreamBlock);
    lines.splice(defaultServerIndex, 0, ...newServerBlock);

    fs.writeFileSync(this.nginxConfig, lines.join('\n'));
  }

  // Add university to management API
  addToManagementAPI(universityId, universityName, port, ragPort, domain) {
    const serverFile = path.join('management-api', 'server.js');
    let serverContent = fs.readFileSync(serverFile, 'utf8');

    // Add to UNIVERSITIES object
    const universitiesRegex = /(const UNIVERSITIES = \{[^}]+)/;
    const match = universitiesRegex.exec(serverContent);
    
    if (match) {
      const newUniversityConfig = `,
  ${universityId}: {
    name: '${universityName}',
    containers: ['librechat-${universityId}', '${universityId}-mongo', '${universityId}-redis', '${universityId}-rag'],
    ports: { librechat: ${port}, rag: ${ragPort} },
    domain: '${domain}'
  }`;

      serverContent = serverContent.replace(/(\};)/, `${newUniversityConfig}$1`);
      fs.writeFileSync(serverFile, serverContent);
    }
  }

  // Remove university
  removeUniversity(universityId) {
    console.log(`🗑️  Removing university: ${universityId}`);

    // Stop containers first
    try {
      execSync(`docker-compose -f ${this.composeFile} stop librechat-${universityId} ${universityId}-mongo ${universityId}-redis ${universityId}-rag`, { stdio: 'inherit' });
      execSync(`docker-compose -f ${this.composeFile} rm -f librechat-${universityId} ${universityId}-mongo ${universityId}-redis ${universityId}-rag`, { stdio: 'inherit' });
    } catch (error) {
      console.warn('⚠️  Could not stop containers (they may not be running)');
    }

    // Remove from docker-compose
    let composeContent = fs.readFileSync(this.composeFile, 'utf8');
    
    // Remove services
    const servicePattern = new RegExp(`  librechat-${universityId}:[\\s\\S]*?(?=  [a-z]|$)`, 'g');
    composeContent = composeContent.replace(servicePattern, '');
    
    // Remove volumes and networks
    composeContent = composeContent.replace(new RegExp(`  ${universityId}-[^:]+:\\s*\\n`, 'g'), '');
    composeContent = composeContent.replace(new RegExp(`  uni-${universityId}:[\\s\\S]*?(?=  [a-z]|$)`, 'g'), '');

    fs.writeFileSync(this.composeFile, composeContent);

    console.log(`✅ University ${universityId} removed successfully!`);
  }

  // List all universities
  listUniversities() {
    const composeContent = fs.readFileSync(this.composeFile, 'utf8');
    const universities = [];
    
    const regex = /librechat-([a-zA-Z0-9-]+):/g;
    let match;
    
    while ((match = regex.exec(composeContent)) !== null) {
      const universityId = match[1];
      const portMatch = composeContent.match(new RegExp(`- "(\\d+):3080"[\\s\\S]*?librechat-${universityId}`));
      const port = portMatch ? portMatch[1] : 'unknown';
      
      universities.push({ id: universityId, port });
    }

    return universities;
  }

  // Deploy all universities
  deploy() {
    console.log('🚀 Deploying multi-university LibreChat system...');
    execSync(`docker-compose -f ${this.composeFile} up -d`, { stdio: 'inherit' });
    console.log('✅ Deployment complete!');
  }

  // Show status
  status() {
    console.log('📊 Multi-University LibreChat Status:');
    execSync(`docker-compose -f ${this.composeFile} ps`, { stdio: 'inherit' });
  }
}

// CLI Interface
const [,, command, ...args] = process.argv;
const provisioner = new UniversityProvisioner();

switch (command) {
  case 'add':
    const [universityId, universityName, domain] = args;
    if (!universityId || !universityName) {
      console.error('Usage: node provision.js add <university-id> <university-name> [domain]');
      process.exit(1);
    }
    provisioner.addUniversity(universityId, universityName, domain);
    break;

  case 'remove':
    const [removeId] = args;
    if (!removeId) {
      console.error('Usage: node provision.js remove <university-id>');
      process.exit(1);
    }
    provisioner.removeUniversity(removeId);
    break;

  case 'list':
    const universities = provisioner.listUniversities();
    console.log('🎓 Configured Universities:');
    universities.forEach(uni => {
      console.log(`  • ${uni.id} (port ${uni.port})`);
    });
    break;

  case 'deploy':
    provisioner.deploy();
    break;

  case 'status':
    provisioner.status();
    break;

  default:
    console.log('🎓 LibreChat Multi-University Provisioner');
    console.log('');
    console.log('Usage:');
    console.log('  node provision.js add <university-id> <university-name> [domain]');
    console.log('  node provision.js remove <university-id>');
    console.log('  node provision.js list');
    console.log('  node provision.js deploy');
    console.log('  node provision.js status');
    console.log('');
    console.log('Examples:');
    console.log('  node provision.js add oxford "Oxford University" oxford.yourdomain.com');
    console.log('  node provision.js add cambridge "Cambridge University"');
    console.log('  node provision.js remove oxford');
    console.log('  node provision.js deploy');
}

module.exports = UniversityProvisioner;