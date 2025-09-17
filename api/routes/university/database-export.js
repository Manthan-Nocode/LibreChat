const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const { logger } = require('@librechat/data-schemas');
const { requireJwtAuth } = require('../../server/middleware');
const { checkAdminOrHigher } = require('../../server/middleware/roles/university');

/**
 * @route GET /university/export/database/tables
 * @desc Get list of all database tables
 * @access University Admin
 */
router.get('/tables', requireJwtAuth, checkAdminOrHigher, async (req, res, next) => {
  try {
    // Get all collections from MongoDB
    const collections = await mongoose.connection.db.listCollections().toArray();

    const tables = collections.map(collection => ({
      name: collection.name,
      type: collection.type,
      count: collection.type === 'view' ? 'view' : 'collection'
    }));

    res.json({
      success: true,
      tables,
      total: tables.length
    });

  } catch (error) {
    logger.error('[DatabaseExport] Error fetching tables:', error);
    next(error);
  }
});

/**
 * @route GET /university/export/database/schema/:tableName
 * @desc Get schema information for a specific table
 * @access University Admin
 */
router.get('/schema/:tableName', requireJwtAuth, checkAdminOrHigher, async (req, res, next) => {
  try {
    const { tableName } = req.params;

    // Validate table name
    if (!mongoose.connection.db.collections().find(c => c.collectionName === tableName)) {
      return res.status(404).json({
        success: false,
        message: 'Table not found'
      });
    }

    // Get sample document to infer schema
    const sample = await mongoose.connection.db.collection(tableName).findOne();

    if (!sample) {
      return res.json({
        success: true,
        tableName,
        fields: [],
        count: 0
      });
    }

    // Extract fields from sample document
    const extractFields = (obj, prefix = '') => {
      const fields = [];

      for (const [key, value] of Object.entries(obj)) {
        const fieldKey = prefix ? `${prefix}.${key}` : key;

        if (value === null) {
          fields.push({ name: fieldKey, type: 'null' });
        } else if (typeof value === 'string') {
          fields.push({ name: fieldKey, type: 'string' });
        } else if (typeof value === 'number') {
          fields.push({ name: fieldKey, type: 'number' });
        } else if (typeof value === 'boolean') {
          fields.push({ name: fieldKey, type: 'boolean' });
        } else if (Array.isArray(value)) {
          fields.push({ name: fieldKey, type: 'array' });
        } else if (typeof value === 'object' && value.constructor.name === 'ObjectId') {
          fields.push({ name: fieldKey, type: 'ObjectId' });
        } else if (typeof value === 'object' && value.constructor.name === 'Date') {
          fields.push({ name: fieldKey, type: 'Date' });
        } else if (typeof value === 'object') {
          fields.push({ name: fieldKey, type: 'object' });
          fields.push(...extractFields(value, fieldKey));
        }
      }

      return fields;
    };

    const fields = extractFields(sample);
    const count = await mongoose.connection.db.collection(tableName).countDocuments();

    res.json({
      success: true,
      tableName,
      fields,
      count
    });

  } catch (error) {
    logger.error('[DatabaseExport] Error fetching schema:', error);
    next(error);
  }
});

/**
 * @route POST /university/export/database/export
 * @desc Export database data to CSV or JSON
 * @access University Admin
 */
router.post('/export', requireJwtAuth, checkAdminOrHigher, async (req, res, next) => {
  try {
    const {
      tables = [],
      format = 'csv',
      fields = [],
      filters = {},
      sanitize = true,
      limit = 10000
    } = req.body;

    // Validate format
    if (!['csv', 'json'].includes(format)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid format. Use csv or json'
      });
    }

    // Get all collections if none specified
    const collections = tables.length > 0
      ? tables
      : (await mongoose.connection.db.listCollections().toArray()).map(c => c.name);

    const results = {};
    let totalRecords = 0;

    // Sensitive fields to exclude
    const sensitiveFields = [
      'password', 'salt', 'hash', 'token', 'key', 'secret',
      'accessToken', 'refreshToken', 'apiKey', 'webhookSecret'
    ];

    for (const tableName of collections) {
      try {
        // Build query
        let query = {};

        // Apply date filters
        if (filters.dateField && filters.startDate && filters.endDate) {
          query[filters.dateField] = {
            $gte: new Date(filters.startDate),
            $lte: new Date(filters.endDate)
          };
        }

        // Apply custom filters
        if (filters.custom) {
          query = { ...query, ...filters.custom };
        }

        // Get data
        const cursor = mongoose.connection.db.collection(tableName)
          .find(query)
          .limit(limit);

        if (fields.length > 0) {
          cursor.project(fields.reduce((proj, field) => ({ ...proj, [field]: 1 }), {}));
        }

        const records = await cursor.toArray();

        // Sanitize data if requested
        const sanitizedRecords = sanitize
          ? records.map(record => sanitizeData(record, sensitiveFields))
          : records;

        // Flatten nested objects for CSV
        const flattenedRecords = format === 'csv'
          ? sanitizedRecords.map(record => flattenObject(record))
          : sanitizedRecords;

        if (flattenedRecords.length > 0) {
          results[tableName] = {
            count: flattenedRecords.length,
            data: flattenedRecords,
            headers: Object.keys(flattenedRecords[0] || {})
          };
          totalRecords += flattenedRecords.length;
        }

        logger.info(`[DatabaseExport] Exported ${flattenedRecords.length} records from ${tableName}`);

      } catch (error) {
        logger.error(`[DatabaseExport] Error exporting ${tableName}:`, error);
        results[tableName] = { error: error.message };
      }
    }

    // Format response
    if (format === 'csv') {
      // For CSV, we'll send a ZIP file with multiple CSV files
      const { spawn } = require('child_process');
      const { createWriteStream } = require('fs');
      const { join } = require('path');
      const os = require('os');

      const tempDir = os.tmpdir();
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const exportDir = join(tempDir, `db-export-${timestamp}`);

      // Create directory and files (simplified - in production, use proper async handling)
      // For now, return JSON response with CSV-ready data
      res.json({
        success: true,
        format: 'csv',
        totalRecords,
        tables: results,
        timestamp: new Date().toISOString()
      });
    } else {
      res.json({
        success: true,
        format: 'json',
        totalRecords,
        tables: results,
        timestamp: new Date().toISOString()
      });
    }

  } catch (error) {
    logger.error('[DatabaseExport] Error during export:', error);
    next(error);
  }
});

/**
 * @route GET /university/export/database/table/:tableName
 * @desc Export a single table with streaming support for large datasets
 * @access University Admin
 */
router.get('/table/:tableName', requireJwtAuth, checkAdminOrHigher, async (req, res, next) => {
  try {
    const { tableName } = req.params;
    const {
      format = 'csv',
      fields: fieldsStr = '',
      limit = 10000,
      skip = 0,
      sanitize = true
    } = req.query;

    // Validate table exists
    const collections = await mongoose.connection.db.listCollections().toArray();
    const tableExists = collections.find(c => c.name === tableName);

    if (!tableExists) {
      return res.status(404).json({
        success: false,
        message: 'Table not found'
      });
    }

    // Parse fields
    const fields = fieldsStr ? fieldsStr.split(',').map(f => f.trim()) : [];

    // Build query
    let cursor = mongoose.connection.db.collection(tableName)
      .find({})
      .skip(parseInt(skip))
      .limit(parseInt(limit));

    if (fields.length > 0) {
      cursor.project(fields.reduce((proj, field) => ({ ...proj, [field]: 1 }), {}));
    }

    // Set response headers
    const timestamp = new Date().toISOString().split('T')[0];
    const filename = `${tableName}-${timestamp}.${format}`;

    res.setHeader('Content-Type', format === 'csv'
      ? 'text/csv'
      : 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

    if (format === 'csv') {
      // Stream CSV data
      let isFirstRecord = true;
      const sensitiveFields = ['password', 'salt', 'hash', 'token', 'key', 'secret'];

      cursor.on('data', (record) => {
        const sanitized = sanitize ? sanitizeData(record, sensitiveFields) : record;
        const flattened = flattenObject(sanitized);

        if (isFirstRecord) {
          // Write headers
          const headers = Object.keys(flattened).join(',');
          res.write(headers + '\n');
          isFirstRecord = false;
        }

        // Write data row
        const row = Object.values(flattened).map(value =>
          typeof value === 'string' && (value.includes(',') || value.includes('"') || value.includes('\n'))
            ? `"${value.replace(/"/g, '""')}"`
            : value
        ).join(',');

        res.write(row + '\n');
      });

      cursor.on('end', () => {
        res.end();
      });

      cursor.on('error', (error) => {
        logger.error(`[DatabaseExport] Stream error for ${tableName}:`, error);
        res.status(500).end('Export failed');
      });

    } else {
      // Stream JSON data
      res.write('[\n');
      let isFirstRecord = true;

      cursor.on('data', (record) => {
        if (!isFirstRecord) {
          res.write(',\n');
        }
        const sanitized = sanitize ? sanitizeData(record) : record;
        res.write(JSON.stringify(sanitized, null, 2));
        isFirstRecord = false;
      });

      cursor.on('end', () => {
        res.write('\n]');
        res.end();
      });

      cursor.on('error', (error) => {
        logger.error(`[DatabaseExport] Stream error for ${tableName}:`, error);
        res.status(500).end('Export failed');
      });
    }

  } catch (error) {
    logger.error('[DatabaseExport] Error exporting table:', error);
    next(error);
  }
});

/**
 * @route GET /university/export/database/stats
 * @desc Get database statistics
 * @access University Admin
 */
router.get('/stats', requireJwtAuth, checkAdminOrHigher, async (req, res, next) => {
  try {
    const collections = await mongoose.connection.db.listCollections().toArray();

    const stats = {};
    let totalSize = 0;

    for (const collection of collections) {
      try {
        const count = await mongoose.connection.db.collection(collection.name).countDocuments();
        const sizeInfo = await mongoose.connection.db.collection(collection.name).stats();

        stats[collection.name] = {
          count,
          size: sizeInfo.size || 0,
          storageSize: sizeInfo.storageSize || 0,
          indexSize: sizeInfo.totalIndexSize || 0,
          avgObjSize: sizeInfo.avgObjSize || 0,
          type: collection.type || 'collection'
        };

        totalSize += (sizeInfo.storageSize || 0);
      } catch (error) {
        stats[collection.name] = { error: error.message };
      }
    }

    res.json({
      success: true,
      database: {
        name: mongoose.connection.name,
        host: mongoose.connection.host,
        port: mongoose.connection.port,
        totalCollections: Object.keys(stats).length,
        totalSize
      },
      collections: stats,
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    logger.error('[DatabaseExport] Error getting database stats:', error);
    next(error);
  }
});

// Helper functions
function sanitizeData(obj, sensitiveFields = []) {
  if (obj === null || typeof obj !== 'object') {
    return obj;
  }

  const sanitized = {};

  for (const [key, value] of Object.entries(obj)) {
    // Check if field is sensitive
    const isSensitive = sensitiveFields.some(field =>
      key.toLowerCase().includes(field.toLowerCase())
    );

    if (isSensitive) {
      sanitized[key] = '[REDACTED]';
    } else if (value === null) {
      sanitized[key] = null;
    } else if (typeof value === 'object' && value.constructor.name === 'ObjectId') {
      sanitized[key] = value.toString();
    } else if (typeof value === 'object' && value.constructor.name === 'Date') {
      sanitized[key] = value.toISOString();
    } else if (typeof value === 'object') {
      sanitized[key] = sanitizeData(value, sensitiveFields);
    } else {
      sanitized[key] = value;
    }
  }

  return sanitized;
}

function flattenObject(obj, prefix = '', separator = '_') {
  const flattened = {};

  for (const [key, value] of Object.entries(obj)) {
    const newKey = prefix ? `${prefix}${separator}${key}` : key;

    if (value === null) {
      flattened[newKey] = null;
    } else if (typeof value === 'object' && value.constructor.name === 'ObjectId') {
      flattened[newKey] = value.toString();
    } else if (typeof value === 'object' && value.constructor.name === 'Date') {
      flattened[newKey] = value.toISOString();
    } else if (typeof value === 'object' && !Array.isArray(value)) {
      Object.assign(flattened, flattenObject(value, newKey, separator));
    } else if (Array.isArray(value)) {
      flattened[`${newKey}_count`] = value.length;
      flattened[`${newKey}_items`] = JSON.stringify(value);
    } else {
      flattened[newKey] = value;
    }
  }

  return flattened;
}

module.exports = router;