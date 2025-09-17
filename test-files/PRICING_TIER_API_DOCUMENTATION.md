# Pricing Tier API Documentation

## Overview

The Pricing Tier API provides enterprise-grade management of user subscription tiers with comprehensive security, performance optimization, and fail-safe mechanisms.

## Base URL

```
http://localhost:3080/api/tier
```

## Authentication

All protected endpoints require JWT authentication using the `Authorization: Bearer <token>` header.

## Security Features

- **JWT Authentication**: Role-based access control
- **Rate Limiting**: Operation-specific limits to prevent abuse
- **Input Validation**: Comprehensive validation and sanitization
- **Audit Logging**: Complete activity tracking
- **Cache Management**: Performance optimization with intelligent caching
- **Fail-Safe Design**: System never breaks, always provides fallback

## Endpoints

### 1. GET /tier/current

Get current user's tier information

**Authentication**: Required  
**Rate Limit**: 100 requests per 15 minutes  
**Cache**: 5 minutes

**Response**:
```json
{
  "success": true,
  "data": {
    "tier": "enterprise",
    "price": 75,
    "features": {
      "dashboard": ["overview", "analytics", "budgets"],
      "sidebar": ["overview", "users", "analytics", "budgets"],
      "components": ["userManagement", "analytics", "budgets"],
      "advanced": true,
      "budgetManagement": true,
      "analytics": true
    },
    "detection_method": "database",
    "user_id": "user-id",
    "updated_at": "2024-01-01T00:00:00.000Z"
  }
}
```

### 2. GET /tier/features

Get available features for a specific tier

**Authentication**: Required  
**Rate Limit**: 100 requests per 15 minutes  
**Cache**: 10 minutes

**Query Parameters**:
- `tier` (optional): `basic`, `professional`, or `enterprise`

**Response**:
```json
{
  "success": true,
  "data": {
    "tier": "enterprise",
    "features": {
      "dashboard": ["overview", "analytics", "budgets"],
      "sidebar": ["overview", "users", "analytics", "budgets"],
      "components": ["userManagement", "analytics", "budgets"],
      "advanced": true,
      "budgetManagement": true,
      "analytics": true
    },
    "feature_count": 6
  }
}
```

### 3. POST /tier/update

Update user's pricing tier

**Authentication**: Required (Admin+)  
**Rate Limit**: 20 requests per 15 minutes

**Request Body**:
```json
{
  "newTier": "enterprise",
  "userId": "target-user-id", // Optional, defaults to current user
  "reason": "Department upgrade request",
  "effectiveDate": "2024-01-01T00:00:00.000Z" // Optional
}
```

**Response**:
```json
{
  "success": true,
  "data": {
    "user_id": "target-user-id",
    "old_tier": "professional",
    "new_tier": "enterprise",
    "price": 75,
    "features": {
      "dashboard": ["overview", "analytics", "budgets"],
      "sidebar": ["overview", "users", "analytics", "budgets"],
      "components": ["userManagement", "analytics", "budgets"],
      "advanced": true,
      "budgetManagement": true,
      "analytics": true
    },
    "updated_at": "2024-01-01T00:00:00.000Z",
    "message": "Tier updated to enterprise"
  }
}
```

### 4. POST /tier/bulk-update

Bulk update multiple users' tiers (Super Admin only)

**Authentication**: Required (Super Admin)  
**Rate Limit**: 5 requests per hour

**Request Body**:
```json
{
  "users": [
    {
      "userId": "user-1-id",
      "newTier": "enterprise"
    },
    {
      "userId": "user-2-id",
      "newTier": "professional"
    }
  ],
  "reason": "Annual department budget reallocation"
}
```

**Response**:
```json
{
  "success": true,
  "data": {
    "results": [
      {
        "user_id": "user-1-id",
        "old_tier": "professional",
        "new_tier": "enterprise",
        "success": true
      },
      {
        "user_id": "user-2-id",
        "old_tier": "basic",
        "new_tier": "professional",
        "success": true
      }
    ],
    "errors": [],
    "summary": {
      "total": 2,
      "successful": 2,
      "failed": 0
    }
  }
}
```

### 5. GET /tier/list

List all available tiers

**Authentication**: None  
**Rate Limit**: 100 requests per 15 minutes  
**Cache**: 30 minutes

**Response**:
```json
{
  "success": true,
  "data": {
    "tiers": [
      {
        "tier": "basic",
        "price": 25,
        "features": {
          "dashboard": ["overview"],
          "sidebar": ["overview", "users"],
          "components": ["userManagement"],
          "advanced": false,
          "budgetManagement": false,
          "analytics": false
        },
        "feature_count": 3
      },
      {
        "tier": "professional",
        "price": 45,
        "features": {
          "dashboard": ["overview", "analytics"],
          "sidebar": ["overview", "users", "analytics"],
          "components": ["userManagement", "analytics"],
          "advanced": true,
          "budgetManagement": false,
          "analytics": true
        },
        "feature_count": 4
      },
      {
        "tier": "enterprise",
        "price": 75,
        "features": {
          "dashboard": ["overview", "analytics", "budgets"],
          "sidebar": ["overview", "users", "analytics", "budgets"],
          "components": ["userManagement", "analytics", "budgets"],
          "advanced": true,
          "budgetManagement": true,
          "analytics": true
        },
        "feature_count": 6
      }
    ],
    "count": 3,
    "currency": "EUR",
    "billing_period": "per_seat_monthly"
  }
}
```

### 6. GET /tier/health

Health check with tier system status

**Authentication**: None  
**Rate Limit**: None

**Response**:
```json
{
  "success": true,
  "data": {
    "status": "healthy",
    "tier_system": {
      "available_tiers": 3,
      "cache_status": "operational",
      "database_status": "operational"
    },
    "timestamp": "2024-01-01T00:00:00.000Z",
    "version": "2.0.0",
    "uptime": 86400
  }
}
```

### 7. GET /tier/audit

Get audit logs (Super Admin only)

**Authentication**: Required (Super Admin)  
**Rate Limit**: 5 requests per hour

**Query Parameters**:
- `limit` (optional, default: 50): Number of logs to return
- `offset` (optional, default: 0): Pagination offset
- `action` (optional): Filter by specific action
- `user_id` (optional): Filter by user ID

**Response**:
```json
{
  "success": true,
  "data": {
    "logs": [
      {
        "id": "audit-log-id",
        "timestamp": "2024-01-01T00:00:00.000Z",
        "action": "TIER_UPDATE",
        "user_id": "admin-user-id",
        "user_email": "admin@example.com",
        "user_role": "SUPER_ADMIN",
        "details": {
          "target_user_id": "user-id",
          "old_tier": "basic",
          "new_tier": "enterprise"
        },
        "endpoint": "/api/tier/update",
        "method": "POST"
      }
    ],
    "pagination": {
      "limit": 50,
      "offset": 0,
      "total": 1
    }
  }
}
```

## Error Responses

All endpoints return standardized error responses:

```json
{
  "success": false,
  "error": "Error description",
  "error_code": "ERROR_CODE",
  "error_id": "unique-error-id",
  "fallback": {
    "tier": "enterprise",
    "features": {...}
  }
}
```

### Common Error Codes

- `VALIDATION_ERROR`: Input validation failed
- `UNAUTHORIZED_ACCESS`: Authentication or authorization failed
- `INSUFFICIENT_PERMISSIONS`: User lacks required permissions
- `RATE_LIMIT_EXCEEDED`: Too many requests
- `TIER_UPDATE_ERROR`: Failed to update tier
- `BULK_VALIDATION_ERROR`: Bulk operation validation failed
- `AUDIT_ACCESS_ERROR`: Failed to access audit logs
- `TIER_SERVICE_ERROR`: General service error

## Rate Limiting

| Operation | Limit | Window |
|-----------|-------|--------|
| Read operations | 100 | 15 minutes |
| Write operations | 20 | 15 minutes |
| Admin operations | 5 | 1 hour |

## Security Headers

All responses include security headers:

```
X-RateLimit-Limit: 100
X-RateLimit-Remaining: 99
X-RateLimit-Reset: 1640995200
X-Content-Type-Options: nosniff
X-Frame-Options: DENY
X-XSS-Protection: 1; mode=block
```

## Testing

Run the comprehensive test suite:

```bash
node test-api-endpoints.js
```

This will test all endpoints with various scenarios including:
- Authentication and authorization
- Input validation
- Rate limiting
- Error handling
- Performance
- Fallback behavior

## Cache Keys

The system uses the following cache keys:

- `tier:${endpoint}:${query}`: Response caching
- `user:${userId}:tier`: User-specific tier data
- `audit:${auditId}`: Audit log entries
- `audit:${user_id}:${action}`: User action audit trails

## Audit Actions

The system logs the following actions:

- `TIER_READ`: Reading tier information
- `FEATURES_READ`: Reading feature information
- `TIER_UPDATE`: Updating user tier
- `BULK_TIER_UPDATE`: Bulk tier updates
- `UNAUTHORIZED_ACCESS`: Failed authorization attempts
- `VALIDATION_ERROR`: Input validation failures
- `AUDIT_ACCESS`: Audit log access
- `TIER_FALLBACK`: Fallback to enterprise tier

## Best Practices

1. **Authentication**: Always include valid JWT tokens
2. **Rate Limiting**: Implement client-side rate limiting
3. **Caching**: Respect cache headers and implement client-side caching
4. **Error Handling**: Always check for `success: false` and handle gracefully
5. **Bulk Operations**: Use bulk updates for multiple users to reduce API calls
6. **Audit Logging**: Monitor audit logs for security analysis

## Performance Considerations

- Average response time: < 100ms
- 95th percentile: < 500ms
- Maximum response time: < 2000ms
- Cache hit rate: > 80%

## Monitoring

Monitor these metrics:

- API response times
- Error rates by endpoint
- Cache hit/miss ratios
- Rate limit violations
- Authentication failures
- Database operation times

## Integration Examples

### JavaScript/Node.js

```javascript
const axios = require('axios');

// Get current tier
const response = await axios.get('http://localhost:3080/api/tier/current', {
  headers: {
    'Authorization': `Bearer ${jwtToken}`
  }
});

console.log(response.data.data.tier);

// Update tier
const updateResponse = await axios.post('http://localhost:3080/api/tier/update', {
  newTier: 'enterprise',
  reason: 'Department upgrade'
}, {
  headers: {
    'Authorization': `Bearer ${adminToken}`
  }
});
```

### Python

```python
import requests

# Get current tier
response = requests.get(
    'http://localhost:3080/api/tier/current',
    headers={'Authorization': f'Bearer {jwt_token}'}
)

print(response.json()['data']['tier'])

# Update tier
update_response = requests.post(
    'http://localhost:3080/api/tier/update',
    json={
        'newTier': 'enterprise',
        'reason': 'Department upgrade'
    },
    headers={'Authorization': f'Bearer {admin_token}'}
)
```

### cURL

```bash
# Get current tier
curl -X GET "http://localhost:3080/api/tier/current" \
  -H "Authorization: Bearer $JWT_TOKEN"

# Update tier
curl -X POST "http://localhost:3080/api/tier/update" \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"newTier": "enterprise", "reason": "Department upgrade"}'
```

## Version History

- **v2.0.0**: Complete rewrite with enterprise-grade security
- **v1.0.0**: Initial implementation with basic functionality

## Support

For issues or questions:
1. Check the comprehensive test results in `api-test-results.json`
2. Review audit logs for debugging
3. Monitor rate limiting headers
4. Check health endpoint for system status