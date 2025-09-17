const { logger } = require('@librechat/data-schemas');
const { getSystemMetricsService } = require('./SystemMetricsService');
const { getMemoryLeakDetector } = require('./MemoryLeakDetector');

/**
 * Comprehensive Performance Monitoring Service
 * Provides real-time performance monitoring, metrics collection, and analysis
 */

class PerformanceMonitoringService {
  constructor() {
    this.metrics = {
      http: new Map(),
      database: new Map(),
      websocket: new Map(),
      external: new Map(),
      custom: new Map()
    };
    
    this.performanceHistory = [];
    this.alerts = [];
    this.thresholds = {
      responseTime: {
        warning: 1000, // 1 second
        critical: 5000 // 5 seconds
      },
      memoryUsage: {
        warning: 80, // 80%
        critical: 95 // 95%
      },
      cpuUsage: {
        warning: 70, // 70%
        critical: 90 // 90%
      },
      errorRate: {
        warning: 5, // 5%
        critical: 10 // 10%
      },
      throughput: {
        warning: 100, // requests per second
        critical: 50 // requests per second
      }
    };
    
    this.config = {
      maxHistorySize: 1000,
      monitoringInterval: 60000, // 1 minute
      aggregationInterval: 5 * 60 * 1000, // 5 minutes
      enableAlerting: true,
      enableDetailedProfiling: true,
      enableRealtimeMonitoring: true
    };
    
    this.alertCallbacks = new Set();
    this.profiles = new Map();
    
    this.initializePerformanceMonitoring();
  }
  
  /**
   * Initialize performance monitoring system
   */
  initializePerformanceMonitoring() {
    // Start metrics collection
    this.startMetricsCollection();
    
    // Start performance profiling
    if (this.config.enableDetailedProfiling) {
      this.startProfiling();
    }
    
    // Start aggregation
    this.startAggregation();
    
    logger.info('[PerformanceMonitoring] Performance monitoring system initialized');
  }
  
  /**
   * Start metrics collection
   */
  startMetricsCollection() {
    setInterval(() => {
      this.collectSystemMetrics();
      this.collectApplicationMetrics();
    }, this.config.monitoringInterval);
  }
  
  /**
   * Start performance profiling
   */
  startProfiling() {
    // Profile HTTP requests
    this.setupHttpProfiling();
    
    // Profile database operations
    this.setupDatabaseProfiling();
    
    // Profile WebSocket operations
    this.setupWebSocketProfiling();
  }
  
  /**
   * Start metrics aggregation
   */
  startAggregation() {
    setInterval(() => {
      this.aggregateMetrics();
      this.checkPerformanceThresholds();
    }, this.config.aggregationInterval);
  }
  
  /**
   * Collect system metrics
   */
  collectSystemMetrics() {
    try {
      const systemMetrics = getSystemMetricsService().getCachedMetrics();
      const memoryStats = getMemoryLeakDetector().getMemoryStats();
      
      const systemPerformance = {
        timestamp: new Date(),
        system: {
          cpu: systemMetrics.system?.cpuUsage || 0,
          memory: systemMetrics.system?.memoryUsage || 0,
          loadAverage: systemMetrics.system?.loadAverage?.[0] || 0,
          uptime: systemMetrics.system?.uptime || 0
        },
        process: {
          memory: memoryStats.current,
          cpu: systemMetrics.process?.cpuUsage || 0,
          uptime: systemMetrics.process?.uptime || 0,
          memoryLeakRisk: systemMetrics.process?.memoryLeakRisk || false
        },
        network: systemMetrics.network || {}
      };
      
      this.storeMetric('system', systemPerformance);
      
    } catch (error) {
      logger.error('[PerformanceMonitoring] Error collecting system metrics:', error);
    }
  }
  
  /**
   * Collect application metrics
   */
  collectApplicationMetrics() {
    const appMetrics = {
      timestamp: new Date(),
      http: this.getHttpMetrics(),
      database: this.getDatabaseMetrics(),
      websocket: this.getWebSocketMetrics(),
      external: this.getExternalMetrics()
    };
    
    this.storeMetric('application', appMetrics);
  }
  
  /**
   * Get HTTP metrics summary
   */
  getHttpMetrics() {
    const httpMetrics = this.metrics.http;
    const now = Date.now();
    const windowStart = now - this.config.monitoringInterval;
    
    let totalRequests = 0;
    let totalResponseTime = 0;
    let errorCount = 0;
    let slowRequests = 0;
    
    for (const [key, metric] of httpMetrics) {
      if (metric.timestamp > windowStart) {
        totalRequests++;
        totalResponseTime += metric.responseTime;
        
        if (metric.error) {
          errorCount++;
        }
        
        if (metric.responseTime > this.thresholds.responseTime.warning) {
          slowRequests++;
        }
      }
    }
    
    return {
      totalRequests,
      averageResponseTime: totalRequests > 0 ? totalResponseTime / totalRequests : 0,
      errorRate: totalRequests > 0 ? (errorCount / totalRequests) * 100 : 0,
      slowRequestRate: totalRequests > 0 ? (slowRequests / totalRequests) * 100 : 0,
      throughput: totalRequests / (this.config.monitoringInterval / 1000) // requests per second
    };
  }
  
  /**
   * Get database metrics summary
   */
  getDatabaseMetrics() {
    const dbMetrics = this.metrics.database;
    const now = Date.now();
    const windowStart = now - this.config.monitoringInterval;
    
    let totalQueries = 0;
    let totalQueryTime = 0;
    let slowQueries = 0;
    
    for (const [key, metric] of dbMetrics) {
      if (metric.timestamp > windowStart) {
        totalQueries++;
        totalQueryTime += metric.executionTime;
        
        if (metric.executionTime > 100) { // 100ms threshold
          slowQueries++;
        }
      }
    }
    
    return {
      totalQueries,
      averageQueryTime: totalQueries > 0 ? totalQueryTime / totalQueries : 0,
      slowQueryRate: totalQueries > 0 ? (slowQueries / totalQueries) * 100 : 0,
      throughput: totalQueries / (this.config.monitoringInterval / 1000) // queries per second
    };
  }
  
  /**
   * Get WebSocket metrics summary
   */
  getWebSocketMetrics() {
    const wsMetrics = this.metrics.websocket;
    const now = Date.now();
    const windowStart = now - this.config.monitoringInterval;
    
    let totalConnections = 0;
    let totalMessages = 0;
    let errorCount = 0;
    let activeConnections = 0;
    
    for (const [key, metric] of wsMetrics) {
      if (metric.timestamp > windowStart) {
        if (metric.type === 'connection') {
          totalConnections++;
        } else if (metric.type === 'message') {
          totalMessages++;
        }
        
        if (metric.error) {
          errorCount++;
        }
      }
    }
    
    // Count active connections (connected in last 5 minutes)
    for (const [key, metric] of wsMetrics) {
      if (metric.type === 'connection' && metric.timestamp > windowStart && !metric.disconnected) {
        activeConnections++;
      }
    }
    
    return {
      totalConnections,
      totalMessages,
      errorRate: (totalConnections + totalMessages) > 0 ? 
        (errorCount / (totalConnections + totalMessages)) * 100 : 0,
      activeConnections,
      messageRate: totalMessages / (this.config.monitoringInterval / 1000) // messages per second
    };
  }
  
  /**
   * Get external service metrics summary
   */
  getExternalMetrics() {
    const externalMetrics = this.metrics.external;
    const now = Date.now();
    const windowStart = now - this.config.monitoringInterval;
    
    let totalCalls = 0;
    let totalResponseTime = 0;
    let errorCount = 0;
    
    for (const [key, metric] of externalMetrics) {
      if (metric.timestamp > windowStart) {
        totalCalls++;
        totalResponseTime += metric.responseTime;
        
        if (metric.error) {
          errorCount++;
        }
      }
    }
    
    return {
      totalCalls,
      averageResponseTime: totalCalls > 0 ? totalResponseTime / totalCalls : 0,
      errorRate: totalCalls > 0 ? (errorCount / totalCalls) * 100 : 0,
      throughput: totalCalls / (this.config.monitoringInterval / 1000) // calls per second
    };
  }
  
  /**
   * Store metric in history
   */
  storeMetric(type, metric) {
    const metricEntry = {
      type,
      data: metric,
      timestamp: new Date()
    };
    
    this.performanceHistory.push(metricEntry);
    
    // Limit history size
    if (this.performanceHistory.length > this.config.maxHistorySize) {
      this.performanceHistory = this.performanceHistory.slice(-this.config.maxHistorySize);
    }
  }
  
  /**
   * Record HTTP request metric
   */
  recordHttpRequest(req, res, responseTime) {
    const metric = {
      timestamp: Date.now(),
      method: req.method,
      url: req.url,
      statusCode: res.statusCode,
      responseTime,
      error: res.statusCode >= 400,
      userAgent: req.get('User-Agent'),
      ip: req.ip,
      userId: req.user?._id
    };
    
    this.metrics.http.set(`${Date.now()}_${Math.random()}`, metric);
    
    // Clean up old metrics
    this.cleanupOldMetrics('http');
  }
  
  /**
   * Record database query metric
   */
  recordDatabaseQuery(operation, collection, executionTime, error = null) {
    const metric = {
      timestamp: Date.now(),
      operation,
      collection,
      executionTime,
      error: error !== null
    };
    
    this.metrics.database.set(`${Date.now()}_${Math.random()}`, metric);
    
    // Clean up old metrics
    this.cleanupOldMetrics('database');
  }
  
  /**
   * Record WebSocket metric
   */
  recordWebSocketMetric(type, socketId, data = {}) {
    const metric = {
      timestamp: Date.now(),
      type, // 'connection', 'message', 'disconnection'
      socketId,
      ...data
    };
    
    this.metrics.websocket.set(`${Date.now()}_${Math.random()}`, metric);
    
    // Clean up old metrics
    this.cleanupOldMetrics('websocket');
  }
  
  /**
   * Record external service call metric
   */
  recordExternalCall(service, endpoint, responseTime, error = null) {
    const metric = {
      timestamp: Date.now(),
      service,
      endpoint,
      responseTime,
      error: error !== null
    };
    
    this.metrics.external.set(`${Date.now()}_${Math.random()}`, metric);
    
    // Clean up old metrics
    this.cleanupOldMetrics('external');
  }
  
  /**
   * Record custom metric
   */
  recordCustomMetric(name, value, metadata = {}) {
    const metric = {
      timestamp: Date.now(),
      name,
      value,
      metadata
    };
    
    this.metrics.custom.set(`${Date.now()}_${Math.random()}`, metric);
    
    // Clean up old metrics
    this.cleanupOldMetrics('custom');
  }
  
  /**
   * Clean up old metrics
   */
  cleanupOldMetrics(type) {
    const now = Date.now();
    const cutoffTime = now - (this.config.monitoringInterval * 10); // Keep 10 intervals
    
    for (const [key, metric] of this.metrics[type]) {
      if (metric.timestamp < cutoffTime) {
        this.metrics[type].delete(key);
      }
    }
  }
  
  /**
   * Setup HTTP profiling
   */
  setupHttpProfiling() {
    // This would be integrated with Express middleware
    // The actual implementation would be in the middleware
  }
  
  /**
   * Setup database profiling
   */
  setupDatabaseProfiling() {
    // This would be integrated with Mongoose middleware
    // The actual implementation would monitor database operations
  }
  
  /**
   * Setup WebSocket profiling
   */
  setupWebSocketProfiling() {
    // This would be integrated with Socket.IO
    // The actual implementation would monitor WebSocket operations
  }
  
  /**
   * Aggregate metrics for performance analysis
   */
  aggregateMetrics() {
    const now = Date.now();
    const windowStart = now - this.config.aggregationInterval;
    
    // Filter recent metrics
    const recentMetrics = this.performanceHistory.filter(metric => 
      metric.timestamp.getTime() > windowStart
    );
    
    // Calculate aggregated metrics
    const aggregated = {
      timestamp: new Date(),
      windowSize: this.config.aggregationInterval,
      http: this.aggregateHttpMetrics(recentMetrics),
      database: this.aggregateDatabaseMetrics(recentMetrics),
      websocket: this.aggregateWebSocketMetrics(recentMetrics),
      external: this.aggregateExternalMetrics(recentMetrics),
      system: this.aggregateSystemMetrics(recentMetrics)
    };
    
    // Store aggregated metrics
    this.storeMetric('aggregated', aggregated);
  }
  
  /**
   * Aggregate HTTP metrics
   */
  aggregateHttpMetrics(metrics) {
    const httpMetrics = metrics.filter(m => m.type === 'application' && m.data.http);
    
    if (httpMetrics.length === 0) return null;
    
    const totalRequests = httpMetrics.reduce((sum, m) => sum + m.data.http.totalRequests, 0);
    const totalResponseTime = httpMetrics.reduce((sum, m) => sum + m.data.http.averageResponseTime * m.data.http.totalRequests, 0);
    
    return {
      totalRequests,
      averageResponseTime: totalRequests > 0 ? totalResponseTime / totalRequests : 0,
      averageErrorRate: httpMetrics.reduce((sum, m) => sum + m.data.http.errorRate, 0) / httpMetrics.length,
      averageThroughput: httpMetrics.reduce((sum, m) => sum + m.data.http.throughput, 0) / httpMetrics.length,
      peakResponseTime: Math.max(...httpMetrics.map(m => m.data.http.averageResponseTime)),
      peakThroughput: Math.max(...httpMetrics.map(m => m.data.http.throughput))
    };
  }
  
  /**
   * Aggregate database metrics
   */
  aggregateDatabaseMetrics(metrics) {
    const dbMetrics = metrics.filter(m => m.type === 'application' && m.data.database);
    
    if (dbMetrics.length === 0) return null;
    
    const totalQueries = dbMetrics.reduce((sum, m) => sum + m.data.database.totalQueries, 0);
    const totalQueryTime = dbMetrics.reduce((sum, m) => sum + m.data.database.averageQueryTime * m.data.database.totalQueries, 0);
    
    return {
      totalQueries,
      averageQueryTime: totalQueries > 0 ? totalQueryTime / totalQueries : 0,
      averageSlowQueryRate: dbMetrics.reduce((sum, m) => sum + m.data.database.slowQueryRate, 0) / dbMetrics.length,
      averageThroughput: dbMetrics.reduce((sum, m) => sum + m.data.database.throughput, 0) / dbMetrics.length,
      peakQueryTime: Math.max(...dbMetrics.map(m => m.data.database.averageQueryTime))
    };
  }
  
  /**
   * Aggregate WebSocket metrics
   */
  aggregateWebSocketMetrics(metrics) {
    const wsMetrics = metrics.filter(m => m.type === 'application' && m.data.websocket);
    
    if (wsMetrics.length === 0) return null;
    
    return {
      totalConnections: wsMetrics.reduce((sum, m) => sum + m.data.websocket.totalConnections, 0),
      totalMessages: wsMetrics.reduce((sum, m) => sum + m.data.websocket.totalMessages, 0),
      averageErrorRate: wsMetrics.reduce((sum, m) => sum + m.data.websocket.errorRate, 0) / wsMetrics.length,
      averageActiveConnections: wsMetrics.reduce((sum, m) => sum + m.data.websocket.activeConnections, 0) / wsMetrics.length,
      averageMessageRate: wsMetrics.reduce((sum, m) => sum + m.data.websocket.messageRate, 0) / wsMetrics.length,
      peakActiveConnections: Math.max(...wsMetrics.map(m => m.data.websocket.activeConnections))
    };
  }
  
  /**
   * Aggregate external service metrics
   */
  aggregateExternalMetrics(metrics) {
    const externalMetrics = metrics.filter(m => m.type === 'application' && m.data.external);
    
    if (externalMetrics.length === 0) return null;
    
    const totalCalls = externalMetrics.reduce((sum, m) => sum + m.data.external.totalCalls, 0);
    const totalResponseTime = externalMetrics.reduce((sum, m) => sum + m.data.external.averageResponseTime * m.data.external.totalCalls, 0);
    
    return {
      totalCalls,
      averageResponseTime: totalCalls > 0 ? totalResponseTime / totalCalls : 0,
      averageErrorRate: externalMetrics.reduce((sum, m) => sum + m.data.external.errorRate, 0) / externalMetrics.length,
      averageThroughput: externalMetrics.reduce((sum, m) => sum + m.data.external.throughput, 0) / externalMetrics.length
    };
  }
  
  /**
   * Aggregate system metrics
   */
  aggregateSystemMetrics(metrics) {
    const systemMetrics = metrics.filter(m => m.type === 'system');
    
    if (systemMetrics.length === 0) return null;
    
    return {
      averageCpuUsage: systemMetrics.reduce((sum, m) => sum + m.data.system.cpu, 0) / systemMetrics.length,
      averageMemoryUsage: systemMetrics.reduce((sum, m) => sum + m.data.system.memory, 0) / systemMetrics.length,
      averageLoadAverage: systemMetrics.reduce((sum, m) => sum + m.data.system.loadAverage, 0) / systemMetrics.length,
      peakCpuUsage: Math.max(...systemMetrics.map(m => m.data.system.cpu)),
      peakMemoryUsage: Math.max(...systemMetrics.map(m => m.data.system.memory)),
      peakLoadAverage: Math.max(...systemMetrics.map(m => m.data.system.loadAverage))
    };
  }
  
  /**
   * Check performance thresholds and trigger alerts
   */
  checkPerformanceThresholds() {
    const latestMetrics = this.getLatestMetrics();
    
    if (!latestMetrics) return;
    
    // Check HTTP performance
    if (latestMetrics.http) {
      this.checkThreshold('responseTime', latestMetrics.http.averageResponseTime);
      this.checkThreshold('errorRate', latestMetrics.http.averageErrorRate);
      this.checkThreshold('throughput', latestMetrics.http.averageThroughput, true);
    }
    
    // Check system performance
    if (latestMetrics.system) {
      this.checkThreshold('memoryUsage', latestMetrics.system.averageMemoryUsage);
      this.checkThreshold('cpuUsage', latestMetrics.system.averageCpuUsage);
    }
    
    // Check database performance
    if (latestMetrics.database) {
      this.checkThreshold('databaseQueryTime', latestMetrics.database.averageQueryTime);
    }
  }
  
  /**
   * Check specific threshold
   */
  checkThreshold(thresholdName, value, isLowerBetter = false) {
    const threshold = this.thresholds[thresholdName];
    if (!threshold) return;
    
    const isWarning = isLowerBetter ? value < threshold.warning : value > threshold.warning;
    const isCritical = isLowerBetter ? value < threshold.critical : value > threshold.critical;
    
    if (isCritical) {
      this.triggerAlert('critical_performance', {
        threshold: thresholdName,
        value,
        thresholdValue: threshold.critical,
        severity: 'critical'
      });
    } else if (isWarning) {
      this.triggerAlert('warning_performance', {
        threshold: thresholdName,
        value,
        thresholdValue: threshold.warning,
        severity: 'warning'
      });
    }
  }
  
  /**
   * Trigger performance alert
   */
  triggerAlert(type, data) {
    const alert = {
      type,
      data,
      timestamp: new Date()
    };
    
    this.alerts.push(alert);
    
    // Limit alerts history
    if (this.alerts.length > 100) {
      this.alerts = this.alerts.slice(-100);
    }
    
    logger.warn('[PerformanceMonitoring] Performance alert:', alert);
    
    // Notify callbacks
    this.alertCallbacks.forEach(callback => {
      try {
        callback(alert);
      } catch (error) {
        logger.error('[PerformanceMonitoring] Alert callback error:', error);
      }
    });
  }
  
  /**
   * Get latest metrics
   */
  getLatestMetrics() {
    if (this.performanceHistory.length === 0) return null;
    
    const latest = this.performanceHistory[this.performanceHistory.length - 1];
    return latest.data;
  }
  
  /**
   * Get performance report
   */
  getPerformanceReport(timeRange = '1h') {
    const now = Date.now();
    let rangeMs;
    
    switch (timeRange) {
      case '1h':
        rangeMs = 60 * 60 * 1000;
        break;
      case '24h':
        rangeMs = 24 * 60 * 60 * 1000;
        break;
      case '7d':
        rangeMs = 7 * 24 * 60 * 60 * 1000;
        break;
      default:
        rangeMs = 60 * 60 * 1000;
    }
    
    const startTime = now - rangeMs;
    const relevantMetrics = this.performanceHistory.filter(metric => 
      metric.timestamp.getTime() > startTime
    );
    
    return {
      timeRange,
      totalMetrics: relevantMetrics.length,
      system: this.generateSystemReport(relevantMetrics),
      http: this.generateHttpReport(relevantMetrics),
      database: this.generateDatabaseReport(relevantMetrics),
      websocket: this.generateWebSocketReport(relevantMetrics),
      external: this.generateExternalReport(relevantMetrics),
      alerts: this.alerts.filter(alert => alert.timestamp.getTime() > startTime),
      timestamp: new Date()
    };
  }
  
  /**
   * Generate system performance report
   */
  generateSystemReport(metrics) {
    const systemMetrics = metrics.filter(m => m.type === 'system');
    
    if (systemMetrics.length === 0) return null;
    
    return {
      averageCpuUsage: systemMetrics.reduce((sum, m) => sum + m.data.system.cpu, 0) / systemMetrics.length,
      averageMemoryUsage: systemMetrics.reduce((sum, m) => sum + m.data.system.memory, 0) / systemMetrics.length,
      averageLoadAverage: systemMetrics.reduce((sum, m) => sum + m.data.system.loadAverage, 0) / systemMetrics.length,
      peakCpuUsage: Math.max(...systemMetrics.map(m => m.data.system.cpu)),
      peakMemoryUsage: Math.max(...systemMetrics.map(m => m.data.system.memory)),
      uptime: systemMetrics[systemMetrics.length - 1]?.data.system.uptime || 0
    };
  }
  
  /**
   * Generate HTTP performance report
   */
  generateHttpReport(metrics) {
    const appMetrics = metrics.filter(m => m.type === 'application');
    
    if (appMetrics.length === 0) return null;
    
    const httpMetrics = appMetrics.map(m => m.data.http).filter(Boolean);
    
    if (httpMetrics.length === 0) return null;
    
    return {
      totalRequests: httpMetrics.reduce((sum, m) => sum + m.totalRequests, 0),
      averageResponseTime: httpMetrics.reduce((sum, m) => sum + m.averageResponseTime * m.totalRequests, 0) / 
                           httpMetrics.reduce((sum, m) => sum + m.totalRequests, 0),
      averageErrorRate: httpMetrics.reduce((sum, m) => sum + m.errorRate, 0) / httpMetrics.length,
      averageThroughput: httpMetrics.reduce((sum, m) => sum + m.throughput, 0) / httpMetrics.length,
      peakResponseTime: Math.max(...httpMetrics.map(m => m.averageResponseTime)),
      peakThroughput: Math.max(...httpMetrics.map(m => m.throughput))
    };
  }
  
  /**
   * Generate database performance report
   */
  generateDatabaseReport(metrics) {
    const appMetrics = metrics.filter(m => m.type === 'application');
    
    if (appMetrics.length === 0) return null;
    
    const dbMetrics = appMetrics.map(m => m.data.database).filter(Boolean);
    
    if (dbMetrics.length === 0) return null;
    
    return {
      totalQueries: dbMetrics.reduce((sum, m) => sum + m.totalQueries, 0),
      averageQueryTime: dbMetrics.reduce((sum, m) => sum + m.averageQueryTime * m.totalQueries, 0) / 
                         dbMetrics.reduce((sum, m) => sum + m.totalQueries, 0),
      averageSlowQueryRate: dbMetrics.reduce((sum, m) => sum + m.slowQueryRate, 0) / dbMetrics.length,
      averageThroughput: dbMetrics.reduce((sum, m) => sum + m.throughput, 0) / dbMetrics.length,
      peakQueryTime: Math.max(...dbMetrics.map(m => m.averageQueryTime))
    };
  }
  
  /**
   * Generate WebSocket performance report
   */
  generateWebSocketReport(metrics) {
    const appMetrics = metrics.filter(m => m.type === 'application');
    
    if (appMetrics.length === 0) return null;
    
    const wsMetrics = appMetrics.map(m => m.data.websocket).filter(Boolean);
    
    if (wsMetrics.length === 0) return null;
    
    return {
      totalConnections: wsMetrics.reduce((sum, m) => sum + m.totalConnections, 0),
      totalMessages: wsMetrics.reduce((sum, m) => sum + m.totalMessages, 0),
      averageErrorRate: wsMetrics.reduce((sum, m) => sum + m.errorRate, 0) / wsMetrics.length,
      averageActiveConnections: wsMetrics.reduce((sum, m) => sum + m.activeConnections, 0) / wsMetrics.length,
      averageMessageRate: wsMetrics.reduce((sum, m) => sum + m.messageRate, 0) / wsMetrics.length,
      peakActiveConnections: Math.max(...wsMetrics.map(m => m.activeConnections))
    };
  }
  
  /**
   * Generate external service performance report
   */
  generateExternalReport(metrics) {
    const appMetrics = metrics.filter(m => m.type === 'application');
    
    if (appMetrics.length === 0) return null;
    
    const externalMetrics = appMetrics.map(m => m.data.external).filter(Boolean);
    
    if (externalMetrics.length === 0) return null;
    
    return {
      totalCalls: externalMetrics.reduce((sum, m) => sum + m.totalCalls, 0),
      averageResponseTime: externalMetrics.reduce((sum, m) => sum + m.averageResponseTime * m.totalCalls, 0) / 
                            externalMetrics.reduce((sum, m) => sum + m.totalCalls, 0),
      averageErrorRate: externalMetrics.reduce((sum, m) => sum + m.errorRate, 0) / externalMetrics.length,
      averageThroughput: externalMetrics.reduce((sum, m) => sum + m.throughput, 0) / externalMetrics.length
    };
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
   * Get real-time metrics
   */
  getRealtimeMetrics() {
    return {
      timestamp: new Date(),
      system: getSystemMetricsService().getCachedMetrics(),
      memory: getMemoryLeakDetector().getMemoryStats(),
      application: {
        http: this.getHttpMetrics(),
        database: this.getDatabaseMetrics(),
        websocket: this.getWebSocketMetrics(),
        external: this.getExternalMetrics()
      }
    };
  }
  
  /**
   * Get performance summary
   */
  getPerformanceSummary() {
    const latest = this.getLatestMetrics();
    
    return {
      status: this.getOverallStatus(latest),
      metrics: latest,
      alerts: this.alerts.slice(-10), // Last 10 alerts
      uptime: process.uptime(),
      timestamp: new Date()
    };
  }
  
  /**
   * Get overall system status
   */
  getOverallStatus(metrics) {
    if (!metrics) return 'unknown';
    
    let criticalCount = 0;
    let warningCount = 0;
    
    // Check HTTP metrics
    if (metrics.http) {
      if (metrics.http.averageResponseTime > this.thresholds.responseTime.critical) criticalCount++;
      else if (metrics.http.averageResponseTime > this.thresholds.responseTime.warning) warningCount++;
      
      if (metrics.http.errorRate > this.thresholds.errorRate.critical) criticalCount++;
      else if (metrics.http.errorRate > this.thresholds.errorRate.warning) warningCount++;
    }
    
    // Check system metrics
    if (metrics.system) {
      if (metrics.system.averageMemoryUsage > this.thresholds.memoryUsage.critical) criticalCount++;
      else if (metrics.system.averageMemoryUsage > this.thresholds.memoryUsage.warning) warningCount++;
      
      if (metrics.system.averageCpuUsage > this.thresholds.cpuUsage.critical) criticalCount++;
      else if (metrics.system.averageCpuUsage > this.thresholds.cpuUsage.warning) warningCount++;
    }
    
    if (criticalCount > 0) return 'critical';
    if (warningCount > 0) return 'warning';
    return 'healthy';
  }
}

// Singleton instance
let performanceMonitoringServiceInstance = null;

/**
 * Get performance monitoring service instance
 */
function getPerformanceMonitoringService() {
  if (!performanceMonitoringServiceInstance) {
    performanceMonitoringServiceInstance = new PerformanceMonitoringService();
  }
  return performanceMonitoringServiceInstance;
}

module.exports = {
  PerformanceMonitoringService,
  getPerformanceMonitoringService
};