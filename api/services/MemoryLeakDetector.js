const { logger } = require('@librechat/data-schemas');
const { webSocketMemoryManager } = require('./WebSocketMemoryManager');

/**
 * Memory Leak Detection and Prevention Service
 * Provides comprehensive monitoring and detection of memory leaks in the WebSocket system
 */

class MemoryLeakDetector {
  constructor() {
    this.baselineMemory = null;
    this.memorySnapshots = [];
    this.leakThresholds = {
      warning: 50 * 1024 * 1024, // 50MB
      critical: 100 * 1024 * 1024, // 100MB
      connectionLeakThreshold: 100, // 100 connections without cleanup
      intervalLeakThreshold: 50, // 50 intervals without cleanup
      timeoutLeakThreshold: 50 // 50 timeouts without cleanup
    };
    
    this.monitoringConfig = {
      snapshotInterval: 60000, // 1 minute
      maxSnapshots: 100,
      analysisInterval: 5 * 60 * 1000, // 5 minutes
      enableAutoCleanup: true,
      enableAlerting: true
    };
    
    this.alertCallbacks = new Set();
    this.leakPatterns = new Map();
    
    this.initializeMemoryMonitoring();
  }
  
  /**
   * Initialize memory monitoring system
   */
  initializeMemoryMonitoring() {
    // Take initial baseline memory snapshot
    this.baselineMemory = this.takeMemorySnapshot();
    
    // Start periodic memory snapshots
    this.snapshotInterval = webSocketMemoryManager.createManagedInterval(() => {
      this.takePeriodicSnapshot();
    }, this.monitoringConfig.snapshotInterval);
    
    // Start periodic leak analysis
    this.analysisInterval = webSocketMemoryManager.createManagedInterval(() => {
      this.analyzeMemoryLeaks();
    }, this.monitoringConfig.analysisInterval);
    
    logger.info('[MemoryLeakDetector] Memory monitoring initialized');
  }
  
  /**
   * Take a comprehensive memory snapshot
   */
  takeMemorySnapshot() {
    const memUsage = process.memoryUsage();
    const memoryStats = webSocketMemoryManager.getMemoryStats();
    
    return {
      timestamp: new Date(),
      process: {
        heapUsed: memUsage.heapUsed,
        heapTotal: memUsage.heapTotal,
        external: memUsage.external,
        rss: memUsage.rss,
        arrayBuffers: memUsage.arrayBuffers
      },
      managed: memoryStats.managed,
      system: {
        uptime: process.uptime(),
        pid: process.pid,
        version: process.version
      }
    };
  }
  
  /**
   * Take periodic memory snapshot and store for analysis
   */
  takePeriodicSnapshot() {
    const snapshot = this.takeMemorySnapshot();
    
    // Store snapshot for analysis
    this.memorySnapshots.push(snapshot);
    
    // Limit snapshot count
    if (this.memorySnapshots.length > this.monitoringConfig.maxSnapshots) {
      this.memorySnapshots = this.memorySnapshots.slice(-this.monitoringConfig.maxSnapshots);
    }
    
    // Check for immediate memory warnings
    this.checkMemoryWarnings(snapshot);
    
    logger.debug('[MemoryLeakDetector] Memory snapshot taken', {
      heapUsed: Math.round(snapshot.process.heapUsed / 1024 / 1024) + 'MB',
      managedResources: snapshot.managed.intervals + snapshot.managed.timeouts + snapshot.managed.connections
    });
  }
  
  /**
   * Check for memory warnings and trigger alerts
   */
  checkMemoryWarnings(snapshot) {
    const heapUsed = snapshot.process.heapUsed;
    
    if (heapUsed > this.leakThresholds.critical) {
      this.triggerAlert('critical_memory', {
        heapUsed,
        threshold: this.leakThresholds.critical,
        snapshot
      });
    } else if (heapUsed > this.leakThresholds.warning) {
      this.triggerAlert('warning_memory', {
        heapUsed,
        threshold: this.leakThresholds.warning,
        snapshot
      });
    }
    
    // Check for resource leaks
    const totalManagedResources = snapshot.managed.intervals + 
                               snapshot.managed.timeouts + 
                               snapshot.managed.connections;
    
    if (totalManagedResources > this.leakThresholds.connectionLeakThreshold) {
      this.triggerAlert('resource_leak', {
        totalResources: totalManagedResources,
        breakdown: snapshot.managed,
        threshold: this.leakThresholds.connectionLeakThreshold
      });
    }
  }
  
  /**
   * Analyze memory trends and detect leaks
   */
  analyzeMemoryLeaks() {
    if (this.memorySnapshots.length < 5) {
      return; // Not enough data for analysis
    }
    
    const recentSnapshots = this.memorySnapshots.slice(-10);
    const analysis = this.performLeakAnalysis(recentSnapshots);
    
    if (analysis.hasLeaks) {
      this.triggerAlert('memory_leak_detected', {
        analysis,
        recommendations: this.generateLeakRecommendations(analysis)
      });
      
      if (this.monitoringConfig.enableAutoCleanup) {
        this.performAutoCleanup(analysis);
      }
    }
    
    // Store leak pattern for trend analysis
    this.storeLeakPattern(analysis);
  }
  
  /**
   * Perform detailed leak analysis
   */
  performLeakAnalysis(snapshots) {
    const analysis = {
      timeRange: {
        start: snapshots[0].timestamp,
        end: snapshots[snapshots.length - 1].timestamp
      },
      memoryGrowth: this.calculateMemoryGrowth(snapshots),
      resourceGrowth: this.calculateResourceGrowth(snapshots),
      hasLeaks: false,
      leakTypes: [],
      severity: 'none'
    };
    
    // Analyze memory growth
    if (analysis.memoryGrowth.heapGrowthRate > 0.1) { // 10% growth
      analysis.hasLeaks = true;
      analysis.leakTypes.push('memory_growth');
      analysis.severity = analysis.memoryGrowth.heapGrowthRate > 0.5 ? 'critical' : 'warning';
    }
    
    // Analyze resource growth
    if (analysis.resourceGrowth.intervalGrowthRate > 0.2) { // 20% growth
      analysis.hasLeaks = true;
      analysis.leakTypes.push('interval_leak');
    }
    
    if (analysis.resourceGrowth.timeoutGrowthRate > 0.2) { // 20% growth
      analysis.hasLeaks = true;
      analysis.leakTypes.push('timeout_leak');
    }
    
    if (analysis.resourceGrowth.connectionGrowthRate > 0.3) { // 30% growth
      analysis.hasLeaks = true;
      analysis.leakTypes.push('connection_leak');
    }
    
    return analysis;
  }
  
  /**
   * Calculate memory growth rates
   */
  calculateMemoryGrowth(snapshots) {
    const first = snapshots[0];
    const last = snapshots[snapshots.length - 1];
    const timeDiff = last.timestamp - first.timestamp;
    
    return {
      heapGrowth: last.process.heapUsed - first.process.heapUsed,
      heapGrowthRate: timeDiff > 0 ? (last.process.heapUsed - first.process.heapUsed) / first.process.heapUsed : 0,
      rssGrowth: last.process.rss - first.process.rss,
      timeDiff
    };
  }
  
  /**
   * Calculate resource growth rates
   */
  calculateResourceGrowth(snapshots) {
    const first = snapshots[0];
    const last = snapshots[snapshots.length - 1];
    
    return {
      intervalGrowth: last.managed.intervals - first.managed.intervals,
      intervalGrowthRate: first.managed.intervals > 0 ? 
        (last.managed.intervals - first.managed.intervals) / first.managed.intervals : 0,
      timeoutGrowth: last.managed.timeouts - first.managed.timeouts,
      timeoutGrowthRate: first.managed.timeouts > 0 ? 
        (last.managed.timeouts - first.managed.timeouts) / first.managed.timeouts : 0,
      connectionGrowth: last.managed.connections - first.managed.connections,
      connectionGrowthRate: first.managed.connections > 0 ? 
        (last.managed.connections - first.managed.connections) / first.managed.connections : 0
    };
  }
  
  /**
   * Generate leak recommendations based on analysis
   */
  generateLeakRecommendations(analysis) {
    const recommendations = [];
    
    if (analysis.leakTypes.includes('memory_growth')) {
      recommendations.push({
        type: 'memory_growth',
        priority: analysis.severity,
        action: 'Force garbage collection and investigate memory allocation patterns',
        immediate: analysis.severity === 'critical'
      });
    }
    
    if (analysis.leakTypes.includes('interval_leak')) {
      recommendations.push({
        type: 'interval_leak',
        priority: 'high',
        action: 'Review setInterval usage and ensure proper cleanup',
        immediate: true
      });
    }
    
    if (analysis.leakTypes.includes('timeout_leak')) {
      recommendations.push({
        type: 'timeout_leak',
        priority: 'high',
        action: 'Review setTimeout usage and ensure proper cleanup',
        immediate: true
      });
    }
    
    if (analysis.leakTypes.includes('connection_leak')) {
      recommendations.push({
        type: 'connection_leak',
        priority: 'high',
        action: 'Review WebSocket connection cleanup procedures',
        immediate: true
      });
    }
    
    return recommendations;
  }
  
  /**
   * Perform automatic cleanup based on analysis
   */
  performAutoCleanup(analysis) {
    logger.info('[MemoryLeakDetector] Performing automatic cleanup based on analysis', analysis);
    
    // Force garbage collection if available
    if (global.gc) {
      global.gc();
    }
    
    // Perform aggressive cleanup if critical
    if (analysis.severity === 'critical') {
      webSocketMemoryManager.performAggressiveCleanup();
    }
    
    // Clean up old snapshots
    if (this.memorySnapshots.length > this.monitoringConfig.maxSnapshots / 2) {
      this.memorySnapshots = this.memorySnapshots.slice(-Math.floor(this.monitoringConfig.maxSnapshots / 2));
    }
  }
  
  /**
   * Store leak pattern for trend analysis
   */
  storeLeakPattern(analysis) {
    const patternKey = `${new Date().toISOString().split('T')[0]}_${analysis.severity}`;
    
    if (!this.leakPatterns.has(patternKey)) {
      this.leakPatterns.set(patternKey, []);
    }
    
    this.leakPatterns.get(patternKey).push({
      timestamp: new Date(),
      analysis
    });
    
    // Clean up old patterns
    const cutoffDate = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000); // 7 days
    for (const [key, patterns] of this.leakPatterns) {
      const filteredPatterns = patterns.filter(p => p.timestamp > cutoffDate);
      if (filteredPatterns.length === 0) {
        this.leakPatterns.delete(key);
      } else {
        this.leakPatterns.set(key, filteredPatterns);
      }
    }
  }
  
  /**
   * Trigger alert with callback notifications
   */
  triggerAlert(type, data) {
    const alert = {
      type,
      timestamp: new Date(),
      data
    };
    
    logger.warn(`[MemoryLeakDetector] Alert triggered: ${type}`, data);
    
    if (this.monitoringConfig.enableAlerting) {
      this.alertCallbacks.forEach(callback => {
        try {
          callback(alert);
        } catch (error) {
          logger.error('[MemoryLeakDetector] Alert callback error:', error);
        }
      });
    }
  }
  
  /**
   * Add alert callback
   */
  addAlertCallback(callback) {
    this.alertCallbacks.add(callback);
  }
  
  /**
   * Remove alert callback
   */
  removeAlertCallback(callback) {
    this.alertCallbacks.delete(callback);
  }
  
  /**
   * Get comprehensive memory report
   */
  getMemoryReport() {
    const currentSnapshot = this.takeMemorySnapshot();
    const recentAnalysis = this.memorySnapshots.length >= 5 ? 
      this.performLeakAnalysis(this.memorySnapshots.slice(-5)) : null;
    
    return {
      current: currentSnapshot,
      baseline: this.baselineMemory,
      recentAnalysis,
      snapshots: this.memorySnapshots.length,
      leakPatterns: Array.from(this.leakPatterns.entries()),
      thresholds: this.leakThresholds,
      monitoringConfig: this.monitoringConfig
    };
  }
  
  /**
   * Get memory statistics
   */
  getMemoryStats() {
    const currentSnapshot = this.takeMemorySnapshot();
    const memoryStats = webSocketMemoryManager.getMemoryStats();
    
    return {
      current: currentSnapshot.process,
      managed: memoryStats.managed,
      thresholds: this.leakThresholds,
      snapshotCount: this.memorySnapshots.length,
      uptime: process.uptime()
    };
  }
  
  /**
   * Clean up resources
   */
  cleanup() {
    if (this.snapshotInterval) {
      webSocketMemoryManager.clearManagedInterval(this.snapshotInterval);
    }
    
    if (this.analysisInterval) {
      webSocketMemoryManager.clearManagedInterval(this.analysisInterval);
    }
    
    this.memorySnapshots = [];
    this.leakPatterns.clear();
    this.alertCallbacks.clear();
    
    logger.info('[MemoryLeakDetector] Cleanup completed');
  }
}

// Singleton instance
let memoryLeakDetectorInstance = null;

/**
 * Get memory leak detector instance
 */
function getMemoryLeakDetector() {
  if (!memoryLeakDetectorInstance) {
    memoryLeakDetectorInstance = new MemoryLeakDetector();
  }
  return memoryLeakDetectorInstance;
}

module.exports = {
  MemoryLeakDetector,
  getMemoryLeakDetector
};