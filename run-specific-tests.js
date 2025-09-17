const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

class SpecificTestRunner {
    constructor() {
        this.testSuites = [
            {
                name: 'Quota Error Trigger Tests',
                file: 'test-quota-error-triggers.js',
                description: 'Quota exceeded error messages, API blocking, WebSocket notifications',
                category: 'Quota Management'
            },
            {
                name: 'Department Management Tests',
                file: 'test-department-management.js',
                description: 'Department CRUD operations, email pattern auto-enrollment',
                category: 'Department Management'
            },
            {
                name: 'Frontend Component Tests',
                file: 'test-frontend-components.js',
                description: 'Component loading, real-time updates, error handling, UI/UX',
                category: 'Frontend Testing'
            },
            {
                name: 'Compliance and Logging Tests',
                file: 'test-compliance-logging.js',
                description: 'Activity logging, compliance reporting, security events',
                category: 'Compliance & Logging'
            }
        ];
        this.overallResults = {
            startTime: new Date(),
            suites: [],
            passed: 0,
            failed: 0,
            total: 0,
            categories: {}
        };
    }

    async runTestSuite(suite) {
        return new Promise((resolve) => {
            console.log(`\n🚀 Running ${suite.name}...`);
            console.log(`📋 ${suite.description}`);
            console.log(`📂 Category: ${suite.category}`);

            const startTime = Date.now();
            const testProcess = spawn('node', [suite.file], {
                cwd: __dirname,
                stdio: 'pipe'
            });

            let output = '';
            let error = '';

            testProcess.stdout.on('data', (data) => {
                const text = data.toString();
                output += text;
                console.log(text.trim());
            });

            testProcess.stderr.on('data', (data) => {
                const text = data.toString();
                error += text;
                console.error(text.trim());
            });

            testProcess.on('close', (code) => {
                const endTime = Date.now();
                const duration = endTime - startTime;

                const suiteResult = {
                    name: suite.name,
                    file: suite.file,
                    description: suite.description,
                    category: suite.category,
                    exitCode: code,
                    duration,
                    output,
                    error,
                    timestamp: new Date().toISOString()
                };

                this.overallResults.suites.push(suiteResult);

                // Initialize category if not exists
                if (!this.overallResults.categories[suite.category]) {
                    this.overallResults.categories[suite.category] = {
                        total: 0,
                        passed: 0,
                        failed: 0
                    };
                }

                // Update category stats
                this.overallResults.categories[suite.category].total++;

                if (code === 0) {
                    console.log(`✅ ${suite.name} completed successfully (${duration}ms)`);
                    this.overallResults.passed++;
                    this.overallResults.categories[suite.category].passed++;
                } else {
                    console.log(`❌ ${suite.name} failed with exit code ${code} (${duration}ms)`);
                    this.overallResults.failed++;
                    this.overallResults.categories[suite.category].failed++;
                }

                this.overallResults.total++;
                resolve(suiteResult);
            });

            testProcess.on('error', (err) => {
                console.error(`❌ Failed to start ${suite.name}:`, err.message);
                const suiteResult = {
                    name: suite.name,
                    file: suite.file,
                    description: suite.description,
                    category: suite.category,
                    exitCode: -1,
                    error: err.message,
                    timestamp: new Date().toISOString()
                };

                this.overallResults.suites.push(suiteResult);
                this.overallResults.failed++;
                this.overallResults.total++;

                // Initialize category if not exists
                if (!this.overallResults.categories[suite.category]) {
                    this.overallResults.categories[suite.category] = {
                        total: 0,
                        passed: 0,
                        failed: 0
                    };
                }
                this.overallResults.categories[suite.category].total++;
                this.overallResults.categories[suite.category].failed++;
                resolve(suiteResult);
            });

            // Set timeout for each test suite (10 minutes)
            setTimeout(() => {
                if (testProcess.exitCode === null) {
                    console.log(`⏰ ${suite.name} timed out, killing process...`);
                    testProcess.kill();

                    const suiteResult = {
                        name: suite.name,
                        file: suite.file,
                        description: suite.description,
                        category: suite.category,
                        exitCode: -1,
                        error: 'Test suite timed out',
                        timestamp: new Date().toISOString()
                    };

                    this.overallResults.suites.push(suiteResult);
                    this.overallResults.failed++;
                    this.overallResults.total++;

                    // Initialize category if not exists
                    if (!this.overallResults.categories[suite.category]) {
                        this.overallResults.categories[suite.category] = {
                            total: 0,
                            passed: 0,
                            failed: 0
                        };
                    }
                    this.overallResults.categories[suite.category].total++;
                    this.overallResults.categories[suite.category].failed++;
                    resolve(suiteResult);
                }
            }, 600000); // 10 minutes timeout
        });
    }

    async checkEnvironment() {
        console.log('🔍 Checking test environment...');

        const checks = [
            {
                name: 'Node.js',
                check: () => {
                    try {
                        const version = process.version;
                        console.log(`✅ Node.js version: ${version}`);
                        return true;
                    } catch (error) {
                        console.log('❌ Node.js not found');
                        return false;
                    }
                }
            },
            {
                name: 'MongoDB Connection',
                check: async () => {
                    try {
                        const { MongoClient } = require('mongodb');
                        const client = new MongoClient(process.env.MONGODB_URI || 'mongodb://localhost:27017');
                        await client.connect();
                        await client.close();
                        console.log('✅ MongoDB connection successful');
                        return true;
                    } catch (error) {
                        console.log('❌ MongoDB connection failed:', error.message);
                        return false;
                    }
                }
            },
            {
                name: 'Required Dependencies',
                check: () => {
                    const dependencies = ['axios', 'ws', 'jwt', 'mongodb', 'perf_hooks'];
                    const missing = [];

                    dependencies.forEach(dep => {
                        try {
                            require(dep);
                        } catch (error) {
                            missing.push(dep);
                        }
                    });

                    if (missing.length === 0) {
                        console.log('✅ All required dependencies are available');
                        return true;
                    } else {
                        console.log(`❌ Missing dependencies: ${missing.join(', ')}`);
                        return false;
                    }
                }
            },
            {
                name: 'Environment Variables',
                check: () => {
                    const required = ['JWT_SECRET', 'MONGODB_URI'];
                    const missing = [];

                    required.forEach(env => {
                        if (!process.env[env]) {
                            missing.push(env);
                        }
                    });

                    if (missing.length === 0) {
                        console.log('✅ All required environment variables are set');
                        return true;
                    } else {
                        console.log(`⚠️  Missing environment variables: ${missing.join(', ')}`);
                        console.log('   Some tests may fail without these variables');
                        return true; // Not fatal, but warn
                    }
                }
            }
        ];

        let allPassed = true;
        for (const check of checks) {
            const result = await check.check();
            allPassed = allPassed && result;
        }

        return allPassed;
    }

    async generateReport() {
        const endTime = new Date();
        const totalDuration = endTime - this.overallResults.startTime;

        console.log('\n📊 Specific Test Requirements Report');
        console.log('=' .repeat(60));
        console.log(`Start Time: ${this.overallResults.startTime.toISOString()}`);
        console.log(`End Time: ${endTime.toISOString()}`);
        console.log(`Total Duration: ${Math.floor(totalDuration / 1000)} seconds`);
        console.log(`Total Suites: ${this.overallResults.total}`);
        console.log(`Passed Suites: ${this.overallResults.passed}`);
        console.log(`Failed Suites: ${this.overallResults.failed}`);
        console.log(`Success Rate: ${((this.overallResults.passed / this.overallResults.total) * 100).toFixed(2)}%`);

        console.log('\n📋 Test Suite Results:');
        this.overallResults.suites.forEach((suite, index) => {
            const status = suite.exitCode === 0 ? '✅ PASSED' : '❌ FAILED';
            console.log(`${index + 1}. ${suite.name} - ${status} (${suite.duration}ms)`);
            console.log(`   Category: ${suite.category}`);
            console.log(`   File: ${suite.file}`);
            console.log(`   Description: ${suite.description}`);
            if (suite.error) {
                console.log(`   Error: ${suite.error}`);
            }
            console.log();
        });

        console.log('📊 Results by Category:');
        Object.entries(this.overallResults.categories).forEach(([category, stats]) => {
            const successRate = stats.total > 0 ? ((stats.passed / stats.total) * 100).toFixed(2) : 0;
            console.log(`${category}: ${stats.passed}/${stats.total} (${successRate}%)`);
        });

        // Check for generated report files
        const reportFiles = [
            'quota-error-trigger-test-report.json',
            'department-management-test-report.json',
            'frontend-component-test-report.json',
            'compliance-logging-test-report.json'
        ];

        console.log('\n📄 Generated Report Files:');
        reportFiles.forEach(file => {
            if (fs.existsSync(file)) {
                const stats = fs.statSync(file);
                console.log(`   ✅ ${file} (${stats.size} bytes)`);
            } else {
                console.log(`   ❌ ${file} (not found)`);
            }
        });

        // Generate combined report
        const combinedReport = {
            summary: {
                startTime: this.overallResults.startTime,
                endTime: endTime,
                totalDuration: totalDuration,
                totalSuites: this.overallResults.total,
                passedSuites: this.overallResults.passed,
                failedSuites: this.overallResults.failed,
                successRate: ((this.overallResults.passed / this.overallResults.total) * 100).toFixed(2)
            },
            categories: this.overallResults.categories,
            suites: this.overallResults.suites,
            generatedFiles: reportFiles.filter(file => fs.existsSync(file))
        };

        fs.writeFileSync('specific-test-requirements-report.json', JSON.stringify(combinedReport, null, 2));
        console.log('\n📄 Combined report saved to: specific-test-requirements-report.json');

        // Generate HTML report
        await this.generateHTMLReport(combinedReport);

        // Test Results Summary
        console.log('\n🎯 Test Results Summary:');
        console.log('='.repeat(50));

        const specificRequirements = [
            {
                requirement: 'Quota Error Messages',
                description: 'Verify if exceeding quotas triggers proper error messages',
                status: this.overallResults.categories['Quota Management']?.passed > 0 ? '✅ PASSED' : '❌ FAILED'
            },
            {
                requirement: 'Department CRUD Operations',
                description: 'Test department create, read, update, delete operations',
                status: this.overallResults.categories['Department Management']?.passed > 0 ? '✅ PASSED' : '❌ FAILED'
            },
            {
                requirement: 'Email Pattern Auto-enrollment',
                description: 'Verify if auto-enrollment works based on email patterns',
                status: this.overallResults.categories['Department Management']?.passed > 0 ? '✅ PASSED' : '❌ FAILED'
            },
            {
                requirement: 'Frontend Component Loading',
                description: 'Test if admin panel components load correctly',
                status: this.overallResults.categories['Frontend Testing']?.passed > 0 ? '✅ PASSED' : '❌ FAILED'
            },
            {
                requirement: 'Real-time Updates',
                description: 'Verify if real-time updates are reflected in components',
                status: this.overallResults.categories['Frontend Testing']?.passed > 0 ? '✅ PASSED' : '❌ FAILED'
            },
            {
                requirement: 'Error Handling',
                description: 'Test if error boundaries catch and display errors gracefully',
                status: this.overallResults.categories['Frontend Testing']?.passed > 0 ? '✅ PASSED' : '❌ FAILED'
            },
            {
                requirement: 'Activity Logging',
                description: 'Verify if all user activities are logged in compliance system',
                status: this.overallResults.categories['Compliance & Logging']?.passed > 0 ? '✅ PASSED' : '❌ FAILED'
            },
            {
                requirement: 'Compliance Reporting',
                description: 'Test if compliance reports are generated correctly',
                status: this.overallResults.categories['Compliance & Logging']?.passed > 0 ? '✅ PASSED' : '❌ FAILED'
            }
        ];

        specificRequirements.forEach(req => {
            console.log(`${req.status} ${req.requirement}`);
            console.log(`   ${req.description}`);
            console.log();
        });
    }

    async generateHTMLReport(report) {
        const html = `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>LibreChat University System - Specific Test Requirements Report</title>
    <style>
        body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            margin: 0;
            padding: 20px;
            background-color: #f5f5f5;
        }
        .container {
            max-width: 1200px;
            margin: 0 auto;
            background: white;
            border-radius: 8px;
            box-shadow: 0 2px 10px rgba(0,0,0,0.1);
            padding: 30px;
        }
        h1 {
            color: #333;
            text-align: center;
            margin-bottom: 30px;
        }
        .summary {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
            gap: 20px;
            margin-bottom: 30px;
        }
        .metric {
            background: #f8f9fa;
            padding: 20px;
            border-radius: 8px;
            text-align: center;
        }
        .metric-value {
            font-size: 2em;
            font-weight: bold;
            color: #007bff;
        }
        .metric-label {
            color: #666;
            margin-top: 5px;
        }
        .requirements {
            margin-bottom: 30px;
        }
        .requirement {
            border: 1px solid #ddd;
            border-radius: 8px;
            margin-bottom: 15px;
            overflow: hidden;
        }
        .requirement-header {
            background: #f8f9fa;
            padding: 15px 20px;
            border-bottom: 1px solid #ddd;
        }
        .requirement-title {
            font-weight: bold;
            font-size: 1.1em;
        }
        .requirement-status {
            float: right;
            font-weight: bold;
        }
        .status-passed {
            color: #28a745;
        }
        .status-failed {
            color: #dc3545;
        }
        .requirement-details {
            padding: 20px;
        }
        .requirement-description {
            color: #666;
            margin-bottom: 10px;
        }
        .test-suites {
            margin-bottom: 30px;
        }
        .test-suite {
            border: 1px solid #ddd;
            border-radius: 8px;
            margin-bottom: 20px;
            overflow: hidden;
        }
        .test-suite-header {
            background: #f8f9fa;
            padding: 15px 20px;
            border-bottom: 1px solid #ddd;
        }
        .test-suite-title {
            font-weight: bold;
            font-size: 1.1em;
        }
        .test-suite-status {
            float: right;
            font-weight: bold;
        }
        .test-suite-details {
            padding: 20px;
        }
        .test-suite-description {
            color: #666;
            margin-bottom: 10px;
        }
        .test-suite-duration {
            color: #007bff;
            font-weight: bold;
        }
        .categories {
            margin-bottom: 30px;
        }
        .category {
            background: #e9ecef;
            padding: 15px;
            border-radius: 8px;
            margin-bottom: 10px;
        }
        .category-name {
            font-weight: bold;
            margin-bottom: 5px;
        }
        .category-stats {
            color: #666;
        }
        .generated-files {
            margin-top: 30px;
        }
        .generated-files h3 {
            margin-bottom: 15px;
        }
        .file-list {
            list-style: none;
            padding: 0;
        }
        .file-list li {
            padding: 8px 0;
            border-bottom: 1px solid #eee;
        }
        .file-list li:last-child {
            border-bottom: none;
        }
        .timestamp {
            color: #666;
            font-size: 0.9em;
            text-align: center;
            margin-top: 30px;
        }
    </style>
</head>
<body>
    <div class="container">
        <h1>LibreChat University System - Specific Test Requirements Report</h1>

        <div class="summary">
            <div class="metric">
                <div class="metric-value">${report.summary.totalSuites}</div>
                <div class="metric-label">Total Test Suites</div>
            </div>
            <div class="metric">
                <div class="metric-value">${report.summary.passedSuites}</div>
                <div class="metric-label">Passed Suites</div>
            </div>
            <div class="metric">
                <div class="metric-value">${report.summary.failedSuites}</div>
                <div class="metric-label">Failed Suites</div>
            </div>
            <div class="metric">
                <div class="metric-value">${report.summary.successRate}%</div>
                <div class="metric-label">Success Rate</div>
            </div>
            <div class="metric">
                <div class="metric-value">${Math.floor(report.summary.totalDuration / 1000)}s</div>
                <div class="metric-label">Total Duration</div>
            </div>
        </div>

        <div class="requirements">
            <h2>Specific Test Requirements</h2>

            <div class="requirement">
                <div class="requirement-header">
                    <div class="requirement-title">Quota Error Messages</div>
                    <div class="requirement-status ${report.categories['Quota Management']?.passed > 0 ? 'status-passed' : 'status-failed'}">
                        ${report.categories['Quota Management']?.passed > 0 ? 'PASSED' : 'FAILED'}
                    </div>
                </div>
                <div class="requirement-details">
                    <div class="requirement-description">Verify if exceeding quotas triggers proper error messages</div>
                    <div>Test coverage: Daily/monthly quota exceeded, API blocking, WebSocket notifications, error recovery</div>
                </div>
            </div>

            <div class="requirement">
                <div class="requirement-header">
                    <div class="requirement-title">Department CRUD Operations</div>
                    <div class="requirement-status ${report.categories['Department Management']?.passed > 0 ? 'status-passed' : 'status-failed'}">
                        ${report.categories['Department Management']?.passed > 0 ? 'PASSED' : 'FAILED'}
                    </div>
                </div>
                <div class="requirement-details">
                    <div class="requirement-description">Test department create, read, update, delete operations</div>
                    <div>Test coverage: Creation with validation, retrieval by ID/code, updates, deletion with constraints</div>
                </div>
            </div>

            <div class="requirement">
                <div class="requirement-header">
                    <div class="requirement-title">Email Pattern Auto-enrollment</div>
                    <div class="requirement-status ${report.categories['Department Management']?.passed > 0 ? 'status-passed' : 'status-failed'}">
                        ${report.categories['Department Management']?.passed > 0 ? 'PASSED' : 'FAILED'}
                    </div>
                </div>
                <div class="requirement-details">
                    <div class="requirement-description">Verify if auto-enrollment works based on email patterns</div>
                    <div>Test coverage: Email domain matching, bulk enrollment, pattern configuration, access control</div>
                </div>
            </div>

            <div class="requirement">
                <div class="requirement-header">
                    <div class="requirement-title">Frontend Component Loading</div>
                    <div class="requirement-status ${report.categories['Frontend Testing']?.passed > 0 ? 'status-passed' : 'status-failed'}">
                        ${report.categories['Frontend Testing']?.passed > 0 ? 'PASSED' : 'FAILED'}
                    </div>
                </div>
                <div class="requirement-details">
                    <div class="requirement-description">Test if admin panel components load correctly</div>
                    <div>Test coverage: BudgetsView, UsersView, DepartmentsView, OverviewView, AnalyticsView</div>
                </div>
            </div>

            <div class="requirement">
                <div class="requirement-header">
                    <div class="requirement-title">Real-time Updates</div>
                    <div class="requirement-status ${report.categories['Frontend Testing']?.passed > 0 ? 'status-passed' : 'status-failed'}">
                        ${report.categories['Frontend Testing']?.passed > 0 ? 'PASSED' : 'FAILED'}
                    </div>
                </div>
                <div class="requirement-details">
                    <div class="requirement-description">Verify if real-time updates are reflected in components</div>
                    <div>Test coverage: WebSocket real-time updates, live sync indicator, component state management</div>
                </div>
            </div>

            <div class="requirement">
                <div class="requirement-header">
                    <div class="requirement-title">Error Handling</div>
                    <div class="requirement-status ${report.categories['Frontend Testing']?.passed > 0 ? 'status-passed' : 'status-failed'}">
                        ${report.categories['Frontend Testing']?.passed > 0 ? 'PASSED' : 'FAILED'}
                    </div>
                </div>
                <div class="requirement-details">
                    <div class="requirement-description">Test if error boundaries catch and display errors gracefully</div>
                    <div>Test coverage: API errors, network errors, auth errors, validation errors, component state management</div>
                </div>
            </div>

            <div class="requirement">
                <div class="requirement-header">
                    <div class="requirement-title">Activity Logging</div>
                    <div class="requirement-status ${report.categories['Compliance & Logging']?.passed > 0 ? 'status-passed' : 'status-failed'}">
                        ${report.categories['Compliance & Logging']?.passed > 0 ? 'PASSED' : 'FAILED'}
                    </div>
                </div>
                <div class="requirement-details">
                    <div class="requirement-description">Verify if all user activities are logged in compliance system</div>
                    <div>Test coverage: API query logging, user activities, security events, accurate timestamps, user roles</div>
                </div>
            </div>

            <div class="requirement">
                <div class="requirement-header">
                    <div class="requirement-title">Compliance Reporting</div>
                    <div class="requirement-status ${report.categories['Compliance & Logging']?.passed > 0 ? 'status-passed' : 'status-failed'}">
                        ${report.categories['Compliance & Logging']?.passed > 0 ? 'PASSED' : 'FAILED'}
                    </div>
                </div>
                <div class="requirement-details">
                    <div class="requirement-description">Test if compliance reports are generated correctly</div>
                    <div>Test coverage: User activity reports, security events, department access, system usage, log retention, export functionality</div>
                </div>
            </div>
        </div>

        <div class="test-suites">
            <h2>Test Suite Results</h2>
            ${report.suites.map(suite => `
                <div class="test-suite">
                    <div class="test-suite-header">
                        <div class="test-suite-title">${suite.name}</div>
                        <div class="test-suite-status ${suite.exitCode === 0 ? 'status-passed' : 'status-failed'}">
                            ${suite.exitCode === 0 ? 'PASSED' : 'FAILED'}
                        </div>
                    </div>
                    <div class="test-suite-details">
                        <div class="test-suite-description">${suite.description}</div>
                        <div class="test-suite-duration">Duration: ${suite.duration}ms</div>
                        <div>Category: ${suite.category}</div>
                        ${suite.error ? `<div class="error-message">Error: ${suite.error}</div>` : ''}
                    </div>
                </div>
            `).join('')}
        </div>

        <div class="categories">
            <h2>Results by Category</h2>
            ${Object.entries(report.categories).map(([category, stats]) => `
                <div class="category">
                    <div class="category-name">${category}</div>
                    <div class="category-stats">
                        ${stats.passed}/${stats.total} (${stats.total > 0 ? ((stats.passed / stats.total) * 100).toFixed(2) : 0}%)
                    </div>
                </div>
            `).join('')}
        </div>

        <div class="generated-files">
            <h3>Generated Report Files</h3>
            <ul class="file-list">
                ${report.generatedFiles.map(file => `<li>📄 ${file}</li>`).join('')}
            </ul>
        </div>

        <div class="timestamp">
            Report generated on ${new Date(report.summary.endTime).toLocaleString()}
        </div>
    </div>
</body>
</html>`;

        fs.writeFileSync('specific-test-requirements-report.html', html);
        console.log('🌐 HTML report saved to: specific-test-requirements-report.html');
    }

    async run() {
        console.log('🎯 LibreChat University System - Specific Test Requirements');
        console.log('=' .repeat(60));

        // Check environment
        const environmentOk = await this.checkEnvironment();
        if (!environmentOk) {
            console.log('❌ Environment checks failed. Please fix the issues before running tests.');
            process.exit(1);
        }

        console.log('\n📋 Test Suites to Run:');
        this.testSuites.forEach((suite, index) => {
            console.log(`${index + 1}. ${suite.name}`);
            console.log(`   Category: ${suite.category}`);
            console.log(`   File: ${suite.file}`);
            console.log(`   Description: ${suite.description}`);
            console.log();
        });

        // Run test suites
        for (const suite of this.testSuites) {
            await this.runTestSuite(suite);
        }

        // Generate report
        await this.generateReport();

        console.log('\n🎉 Specific test requirements execution completed!');

        // Exit with appropriate code
        if (this.overallResults.failed > 0) {
            console.log(`❌ ${this.overallResults.failed} test suite(s) failed. Please check the reports for details.`);
            process.exit(1);
        } else {
            console.log('✅ All test suites passed successfully!');
            process.exit(0);
        }
    }
}

// Run if called directly
if (require.main === module) {
    const runner = new SpecificTestRunner();
    runner.run().catch(error => {
        console.error('❌ Test runner failed:', error);
        process.exit(1);
    });
}

module.exports = SpecificTestRunner;