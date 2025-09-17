# LibreChat University System - Comprehensive Testing Suite

This directory contains a comprehensive testing suite for the LibreChat University Management System. The tests cover all aspects of the system including authentication, API endpoints, WebSocket functionality, university-specific features, and stress testing scenarios.

## Test Suites

### 1. Authentication Tests (`test-authentication-comprehensive.js`)
- **JWT token generation and validation**
- **Role-based access control**
- **Session management**
- **Token refresh mechanisms**
- **Authentication middleware**
- **Password security**

### 2. API Endpoint Tests (`test-api-comprehensive.js`)
- **All university API endpoints**
- **Error handling and validation**
- **Performance metrics**
- **Rate limiting**
- **Concurrent request handling**
- **Data consistency**

### 3. WebSocket Tests (`test-websocket-specific.js`)
- **Connection establishment**
- **Message exchange**
- **Real-time updates**
- **Connection persistence**
- **Reconnection logic**
- **Large message handling**

### 4. University Features Tests (`test-university-features.js`)
- **Budget management**
- **Department operations**
- **Quota management**
- **User management**
- **Analytics and reporting**
- **Data validation**

### 5. Stress Testing (`test-stress-scenarios.js`)
- **High load API testing**
- **WebSocket stress scenarios**
- **Memory leak detection**
- **Rate limiting verification**
- **Connection pool testing**
- **Data validation under load**

### 6. Comprehensive System Tests (`test-university-comprehensive.js`)
- **End-to-end system testing**
- **Integration testing**
- **Cross-component validation**
- **System performance analysis**

## Quick Start

### Prerequisites
- Node.js (v14 or higher)
- MongoDB (running and accessible)
- Environment variables configured:
  - `JWT_SECRET`: Your JWT secret key
  - `MONGODB_URI`: MongoDB connection string
  - `BASE_URL`: Base URL for the application (default: http://localhost:3080)

### Running Individual Tests

```bash
# Run authentication tests
node test-authentication-comprehensive.js

# Run API tests
node test-api-comprehensive.js

# Run WebSocket tests
node test-websocket-specific.js

# Run university features tests
node test-university-features.js

# Run stress tests
node test-stress-scenarios.js

# Run comprehensive system tests
node test-university-comprehensive.js
```

### Running All Tests

```bash
# Run the complete test suite
node run-comprehensive-tests.js
```

## Test Configuration

### Environment Variables

Create a `.env` file in the root directory:

```env
JWT_SECRET=your-super-secret-jwt-key
MONGODB_URI=mongodb://localhost:27017/librechat
BASE_URL=http://localhost:3080
WS_URL=ws://localhost:3080
```

### Test Configuration

You can modify test parameters in each test file:

- **Concurrent users**: Adjust `concurrentUsers` in stress tests
- **Request count**: Modify `requestsPerUser` for load testing
- **Timeouts**: Change timeout values as needed
- **Test data**: Update test data objects for different scenarios

## Generated Reports

Each test suite generates detailed reports:

- **JSON Reports**: Machine-readable results for CI/CD integration
- **HTML Reports**: Human-readable reports with charts and visualizations
- **Console Output**: Real-time test progress and results

### Report Files

- `authentication-test-report.json`
- `api-test-report.json`
- `websocket-test-report.json`
- `university-features-test-report.json`
- `stress-test-report.json`
- `university-test-report.json`
- `comprehensive-test-report.json`
- `comprehensive-test-report.html`

## Test Categories

### Authentication Tests
- JWT token lifecycle
- Role hierarchy validation
- Session persistence
- Password security
- Token refresh mechanisms

### API Tests
- Endpoint availability
- Response time analysis
- Error handling
- Data validation
- Rate limiting
- Concurrency handling

### WebSocket Tests
- Connection stability
- Message reliability
- Real-time synchronization
- Connection recovery
- Performance under load

### University Features
- Budget allocation and tracking
- Department management
- Quota enforcement
- User role management
- Analytics accuracy

### Stress Testing
- High load scenarios
- Memory usage monitoring
- Connection pool efficiency
- Rate limiting effectiveness
- System stability

## Continuous Integration

The test suite is designed for CI/CD integration:

```bash
# Run tests in CI environment
npm test

# Run tests with coverage
npm run test:coverage

# Run specific test category
npm run test:auth
npm run test:api
npm run test:websocket
npm run test:stress
```

## Troubleshooting

### Common Issues

1. **MongoDB Connection Errors**
   - Ensure MongoDB is running
   - Check MONGODB_URI environment variable
   - Verify network connectivity

2. **JWT Validation Errors**
   - Verify JWT_SECRET is set correctly
   - Check token expiration settings
   - Ensure consistent secret key usage

3. **WebSocket Connection Failures**
   - Verify WebSocket server is running
   - Check WS_URL environment variable
   - Ensure proper authentication headers

4. **Test Timeouts**
   - Increase timeout values in test configuration
   - Check server performance
   - Verify network stability

### Debug Mode

Run tests with debug output:

```bash
DEBUG=test* node run-comprehensive-tests.js
```

## Performance Monitoring

The test suite collects performance metrics:

- **Response times**: Average, min, max
- **Success rates**: Request completion percentages
- **Memory usage**: Heap and RSS monitoring
- **Connection metrics**: Active connections, throughput
- **Error rates**: Failure analysis by category

## Contributing

### Adding New Tests

1. Create test file following existing patterns
2. Add test suite to `run-comprehensive-tests.js`
3. Include appropriate error handling
4. Add performance metrics collection
5. Update documentation

### Test Best Practices

- Use descriptive test names
- Include comprehensive error scenarios
- Test both success and failure cases
- Collect meaningful performance metrics
- Provide clear test documentation

## Security Considerations

- Test with realistic security scenarios
- Validate input sanitization
- Test authentication bypass attempts
- Verify rate limiting effectiveness
- Test for common vulnerabilities

## License

This test suite is part of the LibreChat project and follows the same license terms.

## Support

For issues or questions:
1. Check the troubleshooting section
2. Review generated test reports
3. Check console output for detailed error messages
4. Verify environment configuration
5. Consult the main LibreChat documentation