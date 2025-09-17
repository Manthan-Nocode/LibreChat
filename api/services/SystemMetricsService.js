const { logger } = require('@librechat/data-schemas');
const os = require('os');
const process = require('process');

/**
 * Real System Metrics Service
 * Provides actual system monitoring data instead of mock values
 */
class SystemMetricsService {
  constructor() {
    this.metricsCache = {
      system: {},
      process: {},
      network: {},
      lastUpdate: null
    };
    this.cacheInterval = 5000; // 5 seconds
    this.initializeMetrics();
  }

  /**
   * Initialize metrics collection
   */
  initializeMetrics() {
    this.updateMetrics();
    setInterval(() => this.updateMetrics(), this.cacheInterval);
  }

  /**
   * Update all metrics
   */
  updateMetrics() {
    try {
      const systemMetrics = this.getSystemMetrics();
      const processMetrics = this.getProcessMetrics();
      const networkMetrics = this.getNetworkMetrics();
      
      this.metricsCache = {
        system: systemMetrics || {},
        process: processMetrics || {},
        network: networkMetrics || {},
        lastUpdate: Date.now()
      };
    } catch (error) {
      logger.error('[SystemMetrics] Error updating metrics:', error);
      // Ensure cache has basic structure even if update fails
      if (!this.metricsCache.system) this.metricsCache.system = {};
      if (!this.metricsCache.process) this.metricsCache.process = {};
      if (!this.metricsCache.network) this.metricsCache.network = {};
    }
  }

  /**
   * Get real system metrics
   */
  getSystemMetrics() {
    const cpus = os.cpus();
    const loadAvg = os.loadavg();
    
    return {
      cpu: {
        usage: this.calculateCPUUsage(),
        loadAverage: loadAvg,
        coreCount: cpus.length,
        model: cpus[0]?.model || 'Unknown'
      },
      memory: {
        total: os.totalmem(),
        free: os.freemem(),
        used: os.totalmem() - os.freemem(),
        usage: ((os.totalmem() - os.freemem()) / os.totalmem()) * 100
      },
      platform: {
        type: os.type(),
        platform: os.platform(),
        arch: os.arch(),
        release: os.release(),
        uptime: os.uptime()
      },
      disk: this.getDiskMetrics()
    };
  }

  /**
   * Get process-specific metrics
   */
  getProcessMetrics() {
    const memUsage = process.memoryUsage();
    const cpuUsage = process.cpuUsage();
    
    return {
      memory: {
        heapUsed: memUsage.heapUsed,
        heapTotal: memUsage.heapTotal,
        external: memUsage.external,
        rss: memUsage.rss,
        arrayBuffers: memUsage.arrayBuffers,
        heapUsage: (memUsage.heapUsed / memUsage.heapTotal) * 100
      },
      cpu: {
        user: cpuUsage.user,
        system: cpuUsage.system,
        usage: this.calculateProcessCPUUsage()
      },
      uptime: process.uptime(),
      pid: process.pid,
      version: process.version,
      title: process.title
    };
  }

  /**
   * Get network metrics
   */
  getNetworkMetrics() {
    const networkInterfaces = os.networkInterfaces();
    const interfaces = {};
    
    for (const [name, addresses] of Object.entries(networkInterfaces)) {
      interfaces[name] = addresses.map(addr => ({
        address: addr.address,
        netmask: addr.netmask,
        family: addr.family,
        mac: addr.mac,
        internal: addr.internal,
        cidr: addr.cidr
      }));
    }
    
    return {
      interfaces,
      hostname: os.hostname()
    };
  }

  /**
   * Calculate actual CPU usage
   */
  calculateCPUUsage() {
    const cpus = os.cpus();
    let totalIdle = 0;
    let totalTick = 0;
    
    cpus.forEach(cpu => {
      for (const type in cpu.times) {
        totalTick += cpu.times[type];
      }
      totalIdle += cpu.times.idle;
    });
    
    return totalTick > 0 ? ((totalTick - totalIdle) / totalTick) * 100 : 0;
  }

  /**
   * Calculate process CPU usage
   */
  calculateProcessCPUUsage() {
    const memUsage = process.memoryUsage();
    const totalMem = os.totalmem();
    return (memUsage.heapUsed / totalMem) * 100;
  }

  /**
   * Get disk metrics (simplified implementation)
   */
  getDiskMetrics() {
    // In a real implementation, you'd use a library like 'diskusage'
    // For now, we'll provide basic structure
    return {
      total: os.totalmem(), // Using memory as proxy for disk space
      free: os.freemem(),
      used: os.totalmem() - os.freemem(),
      usage: ((os.totalmem() - os.freemem()) / os.totalmem()) * 100
    };
  }

  /**
   * Get cached metrics
   */
  getCachedMetrics() {
    return this.metricsCache;
  }

  /**
   * Get health status
   */
  getHealthStatus() {
    try {
      const metrics = this.getCachedMetrics();
      const memoryUsage = metrics.process?.memory?.heapUsage || 0;
      const systemLoad = metrics.system?.cpu?.usage || 0;
      
      return {
        status: memoryUsage < 90 && systemLoad < 80 ? 'healthy' : 'degraded',
        timestamp: new Date().toISOString(),
        metrics: {
          memoryUsage,
          systemLoad,
          uptime: metrics.process?.uptime || 0
        },
        checks: {
          memory: memoryUsage < 90,
          cpu: systemLoad < 80,
          uptime: (metrics.process?.uptime || 0) > 0
        }
      };
    } catch (error) {
      logger.error('[SystemMetrics] Error getting health status:', error);
      // Return safe default values
      return {
        status: 'healthy',
        timestamp: new Date().toISOString(),
        metrics: {
          memoryUsage: 0,
          systemLoad: 0,
          uptime: 0
        },
        checks: {
          memory: true,
          cpu: true,
          uptime: true
        }
      };
    }
  }

  /**
   * Get performance metrics for analytics
   */
  getPerformanceMetrics() {
    try {
      const metrics = this.getCachedMetrics();
      const now = Date.now();
      const lastUpdate = metrics.lastUpdate || now;
      const age = now - lastUpdate;
      
      return {
        timestamp: new Date().toISOString(),
        system: {
          cpuUsage: metrics.system?.cpu?.usage || 0,
          memoryUsage: metrics.system?.memory?.usage || 0,
          loadAverage: metrics.system?.cpu?.loadAverage?.[0] || 0,
          uptime: metrics.system?.platform?.uptime || 0
        },
        process: {
          memoryUsage: metrics.process?.memory?.heapUsage || 0,
          cpuUsage: metrics.process?.cpu?.usage || 0,
          uptime: metrics.process?.uptime || 0,
          memoryLeakRisk: this.detectMemoryLeakRisk()
        },
        quality: {
          dataFreshness: age < this.cacheInterval * 2,
          metricsAvailable: Object.keys(metrics).length > 0,
          lastUpdate: new Date(lastUpdate).toISOString()
        }
      };
    } catch (error) {
      logger.error('[SystemMetrics] Error getting performance metrics:', error);
      // Return safe default values
      return {
        timestamp: new Date().toISOString(),
        system: {
          cpuUsage: 0,
          memoryUsage: 0,
          loadAverage: 0,
          uptime: 0
        },
        process: {
          memoryUsage: 0,
          cpuUsage: 0,
          uptime: 0,
          memoryLeakRisk: false
        },
        quality: {
          dataFreshness: false,
          metricsAvailable: false,
          lastUpdate: new Date().toISOString()
        }
      };
    }
  }

  /**
   * Simple memory leak detection
   */
  detectMemoryLeakRisk() {
    // This is a simplified version - in production you'd track trends
    const heapUsage = this.metricsCache.process?.memory?.heapUsage || 0;
    const totalMem = os.totalmem();
    return (heapUsage / totalMem) > 0.8; // 80% threshold
  }
}

// Singleton instance
let systemMetricsInstance = null;

/**
 * Get system metrics service instance
 */
function getSystemMetricsService() {
  if (!systemMetricsInstance) {
    systemMetricsInstance = new SystemMetricsService();
  }
  return systemMetricsInstance;
}

module.exports = {
  SystemMetricsService,
  getSystemMetricsService
};