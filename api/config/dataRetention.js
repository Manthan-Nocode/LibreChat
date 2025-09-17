/**
 * Data Retention Policy Configuration
 * Defines retention periods and cleanup policies for different data types
 */

module.exports = {
  // Retention periods in seconds
  retentionPeriods: {
    // Usage data retention
    usage: {
      standard: 30 * 24 * 60 * 60,          // 30 days - GDPR compliance for usage data
      extended: 90 * 24 * 60 * 60,          // 90 days - for departments with special requirements
      archive: 365 * 24 * 60 * 60,           // 1 year - for historical analysis
      research: 3 * 365 * 24 * 60 * 60       // 3 years - for research purposes
    },

    // Audit log retention based on severity
    audit: {
      low: 90 * 24 * 60 * 60,               // 90 days - Low severity logs
      medium: 180 * 24 * 60 * 60,            // 6 months - Medium severity logs
      high: 730 * 24 * 60 * 60,             // 2 years - High severity logs
      critical: 2555 * 24 * 60 * 60,         // 7 years - Critical security events (SOX compliance)
      investigation: 2555 * 24 * 60 * 60,     // 7 years - Logs under investigation
      compliance: 10 * 365 * 24 * 60 * 60    // 10 years - Compliance-related logs
    },

    // API monitoring data retention
    api: {
      metrics: 30 * 24 * 60 * 60,            // 30 days - General API metrics
      errors: 180 * 24 * 60 * 60,             // 6 months - Error logs
      security: 730 * 24 * 60 * 60,           // 2 years - Security events
      performance: 90 * 24 * 60 * 60          // 90 days - Performance metrics
    },

    // System data retention
    system: {
      sessions: 24 * 60 * 60,                 // 24 hours - Session data
      cache: 1 * 24 * 60 * 60,                // 1 day - Cache data
      temporaryFiles: 24 * 60 * 60,           // 24 hours - Temporary files
      logs: 30 * 24 * 60 * 60,               // 30 days - System logs
      backups: 90 * 24 * 60 * 60,             // 90 days - Backups
      orphanedData: 7 * 24 * 60 * 60          // 7 days - Orphaned data
    },

    // User data retention
    userData: {
      inactive: 180 * 24 * 60 * 60,           // 6 months - Inactive user data
      deleted: 30 * 24 * 60 * 60,             // 30 days - Soft-deleted users
      anonymized: 365 * 24 * 60 * 60          // 1 year - Anonymized user data
    }
  },

  // Cleanup schedules
  schedules: {
    daily: {
      time: '02:00',                          // 2 AM daily
      operations: [
        'cleanupExpiredSessions',
        'cleanupTemporaryFiles',
        'cleanupCacheData',
        'cleanupOrphanedData'
      ]
    },
    weekly: {
      day: 'sunday',                          // Sunday
      time: '03:00',                          // 3 AM
      operations: [
        'cleanupOldUsageData',
        'cleanupApiMetrics',
        'cleanupAuditLogs',
        'generateRetentionReport'
      ]
    },
    monthly: {
      day: 1,                                // 1st of the month
      time: '04:00',                          // 4 AM
      operations: [
        'archiveHistoricalData',
        'cleanupOldIndexes',
        'optimizeDatabase',
        'generateComplianceReport'
      ]
    }
  },

  // Compliance requirements
  compliance: {
    gdpr: {
      dataMinimization: true,
      purposeLimitation: true,
      retentionLimitation: true,
      accuracy: true,
      storageLimitation: true,
      integrityConfidentiality: true,
      accountability: true,
      maxRetentionDays: 30                    // For personal usage data
    },
    sox: {
      financialRecordRetention: true,
      auditTrailRetention: true,
      accessControl: true,
      changeManagement: true,
      minRetentionDays: 2555                  // 7 years for financial data
    },
    hipaa: {
      protectedHealthInfo: false,              // Not applicable - no health data
      securityRule: true,
      privacyRule: false,
      breachNotification: false,
      minRetentionDays: 1825                  // 5 years if applicable
    }
  },

  // Data classification
  dataClassification: {
    public: {
      retentionPeriod: 'usage.standard',
      encryptionRequired: false,
      accessLogging: false
    },
    internal: {
      retentionPeriod: 'usage.extended',
      encryptionRequired: false,
      accessLogging: true
    },
    confidential: {
      retentionPeriod: 'audit.high',
      encryptionRequired: true,
      accessLogging: true
    },
    restricted: {
      retentionPeriod: 'audit.critical',
      encryptionRequired: true,
      accessLogging: true,
      additionalControls: true
    }
  },

  // Archiving policies
  archiving: {
    enabled: true,
    compression: true,
    encryption: true,
    formats: ['json', 'csv', 'parquet'],
    storage: 'cold',                           // cold storage for archived data
    indexing: true,                           // maintain search indexes
    accessRestrictions: true                   // restricted access to archived data
  },

  // Anonymization policies
  anonymization: {
    enabled: true,
    methods: [
      'generalization',                        // Replace specific values with ranges
      'pseudonymization',                      // Replace identifiers with pseudonyms
      'aggregation',                          // Use aggregated data instead of individual records
      'masking'                               // Hide sensitive data
    ],
    retentionPeriod: 'userData.anonymized',
    irreversible: true                        // Cannot be reversed
  },

  // Data export and deletion policies
  exportDeletion: {
    userRequest: {
      format: ['json', 'csv'],
      retention: 30 * 24 * 60 * 60,           // 30 days to download exported data
      encryption: true,
      authentication: true
    },
    systemExport: {
      format: ['json', 'csv', 'database'],
      retention: 7 * 24 * 60 * 60,            // 7 days for system exports
      encryption: true,
      auditTrail: true
    },
    deletion: {
      method: 'secure',                        // Secure deletion
      verification: true,                      // Verify deletion
      backupRetention: 30 * 24 * 60 * 60      // Keep backups for 30 days
    }
  },

  // Monitoring and alerting
  monitoring: {
    retentionViolations: {
      enabled: true,
      threshold: 100,                         // Alert after 100 violations
      severity: 'high'
    },
    cleanupFailures: {
      enabled: true,
      threshold: 3,                           // Alert after 3 consecutive failures
      severity: 'medium'
    },
    storageUsage: {
      enabled: true,
      threshold: 90,                          // Alert at 90% storage capacity
      severity: 'medium'
    },
    performanceImpact: {
      enabled: true,
      threshold: 1000,                        // Alert if cleanup takes > 1000ms
      severity: 'low'
    }
  },

  // Regional compliance variations
  regionalPolicies: {
    eu: {
      retentionMultiplier: 1.0,               // Standard GDPR retention
      userRights: 'enhanced',                  // Enhanced user rights
      dataPortability: true,                  // Data portability required
      rightToForget: true                     // Right to be forgotten
    },
    us: {
      retentionMultiplier: 1.2,               // 20% longer retention for US laws
      userRights: 'standard',                  // Standard user rights
      dataPortability: false,                 // Data portability not required
      rightToForget: false                    // No right to be forgotten
    },
    other: {
      retentionMultiplier: 1.0,               // Standard retention
      userRights: 'standard',                  // Standard user rights
      dataPortability: false,                 // Data portability not required
      rightToForget: false                    // No right to be forgotten
    }
  },

  // Special handling for different data types
  specialHandling: {
    researchData: {
      retentionPeriod: 'usage.research',
      irbRequired: true,                      // IRB approval required
      anonymizationRequired: true,             // Must be anonymized
      publicationRestrictions: true            // Cannot be published without review
    },
    financialData: {
      retentionPeriod: 'audit.compliance',
      encryptionRequired: true,               // Must be encrypted
      accessRestrictions: true,                // Restricted access
      auditLevel: 'high'                       // High-level audit requirements
    },
    personalData: {
      retentionPeriod: 'usage.standard',
      encryptionRequired: true,               // Must be encrypted
      consentRequired: true,                   // User consent required
      anonymizationOnExpiration: true          // Anonymize on expiration
    }
  },

  // Database-specific settings
  database: {
    mongodb: {
      ttlEnabled: true,                        // Enable TTL indexes
      backgroundIndexing: true,                // Create indexes in background
      writeConcern: 'majority',               // Write concern for safety
      readConcern: 'majority'                 // Read concern for consistency
    },
    redis: {
      ttlEnabled: true,                        // Enable TTL for cache
      maxMemory: '2gb',                       // Maximum memory usage
      evictionPolicy: 'allkeys-lru'           // Eviction policy
    }
  }
};