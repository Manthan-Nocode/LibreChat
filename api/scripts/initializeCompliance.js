const mongoose = require('mongoose');
const { UniversityPolicy, UniversityAudit } = require('../models/university');

// Initialize default compliance policies and audit logs
const initializeComplianceData = async () => {
  try {
    console.log('Initializing compliance data...');
    
    // Check if policies already exist
    const existingPolicies = await UniversityPolicy.countDocuments();
    
    if (existingPolicies === 0) {
      console.log('Creating default compliance policies...');
      
      const defaultPolicies = [
        {
          name: 'Data Usage Policy',
          policyId: 'DUP-001',
          category: 'data_usage',
          status: 'active',
          description: 'Defines acceptable use of AI models and data processing within the university system',
          content: `This policy outlines the acceptable use of artificial intelligence models and data processing capabilities within the university system.

**Key Requirements:**
1. All data must be used in accordance with FERPA and GDPR regulations
2. Students and faculty must not process sensitive personal information without proper authorization
3. Commercial use of university AI resources is prohibited
4. All usage must comply with model provider terms of service

**Prohibited Activities:**
- Processing of sensitive health information without authorization
- Generating inappropriate or harmful content
- Attempting to reverse engineer or extract model parameters
- Sharing access credentials with unauthorized individuals

**Monitoring and Enforcement:**
This policy is automatically monitored through usage logs and compliance checking systems. Violations may result in temporary or permanent suspension of access privileges.`,
          objectives: [
            'Ensure FERPA and GDPR compliance',
            'Protect sensitive university data',
            'Maintain ethical AI usage standards',
            'Prevent unauthorized commercial use'
          ],
          scope: {
            appliesTo: ['all_users'],
            departments: [],
            excludedUsers: []
          },
          rules: [
            {
              ruleId: 'DUP-001-R1',
              title: 'No Sensitive Data Processing',
              description: 'Users must not process sensitive personal, health, or financial information',
              mandatory: true,
              severity: 'high'
            },
            {
              ruleId: 'DUP-001-R2',
              title: 'Commercial Use Prohibition',
              description: 'University AI resources may not be used for commercial purposes',
              mandatory: true,
              severity: 'medium'
            }
          ],
          effectiveFrom: new Date(),
          reviewDue: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000), // 1 year
          owner: null, // Will be set to admin user
          monitoring: {
            automated: true,
            frequency: 'continuous',
            alertThresholds: {
              violationCount: 3,
              timeframe: 'monthly'
            }
          },
          complianceFrameworks: [
            {
              framework: 'ferpa',
              requirement: 'Educational Record Protection',
              mappedControls: ['access_control', 'data_classification']
            },
            {
              framework: 'gdpr',
              requirement: 'Data Processing Compliance',
              mappedControls: ['consent_management', 'data_minimization']
            }
          ]
        },
        {
          name: 'Model Access Controls',
          policyId: 'MAC-001',
          category: 'access_control',
          status: 'active',
          description: 'Defines access controls and authorization requirements for different AI models and features',
          content: `This policy establishes access controls for AI models and system features based on user roles and academic standing.

**Access Levels:**
1. **Students**: Access to cost-optimized models with daily/monthly quotas
2. **Faculty**: Access to premium models with higher quotas
3. **Administrators**: Full system access with monitoring capabilities

**Model Classification:**
- **Cost-Optimized Models**: Available to all users with quota restrictions
- **Premium Models**: Requires faculty status or special approval
- **Experimental Models**: Restricted to authorized research projects

**Quota Management:**
- Daily and monthly usage limits based on role
- Budget controls to prevent excessive spending
- Automatic suspension when limits are exceeded

**Authorization Process:**
All access requests are automatically evaluated based on user role and current quota status. Manual approval may be required for premium model access or quota increases.`,
          objectives: [
            'Control access to expensive premium models',
            'Ensure fair resource allocation',
            'Prevent budget overruns',
            'Maintain system performance'
          ],
          scope: {
            appliesTo: ['all_users'],
            departments: [],
            excludedUsers: []
          },
          rules: [
            {
              ruleId: 'MAC-001-R1',
              title: 'Role-Based Access Control',
              description: 'Users can only access models appropriate for their role level',
              mandatory: true,
              severity: 'high'
            },
            {
              ruleId: 'MAC-001-R2',
              title: 'Quota Compliance',
              description: 'Users must stay within assigned daily and monthly quotas',
              mandatory: true,
              severity: 'medium'
            }
          ],
          effectiveFrom: new Date(),
          reviewDue: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000), // 1 year
          owner: null, // Will be set to admin user
          monitoring: {
            automated: true,
            frequency: 'continuous',
            alertThresholds: {
              violationCount: 5,
              timeframe: 'daily'
            }
          }
        },
        {
          name: 'Budget Management Policy',
          policyId: 'BMP-001',
          category: 'budget_management',
          status: 'active',
          description: 'Establishes budget controls, spending limits, and financial oversight for AI resource usage',
          content: `This policy defines budget management procedures for AI resource consumption across university departments.

**Budget Structure:**
- Department-level budgets allocated monthly/semester
- User-level quotas derived from department budgets  
- Emergency funds for critical academic needs
- Cost tracking and reporting requirements

**Spending Controls:**
- Automatic alerts at 80% budget utilization
- Spending freeze at 90% utilization
- Manual approval required for budget increases
- Real-time cost monitoring and reporting

**Responsibility:**
Department heads are responsible for monitoring and managing their allocated budgets. Finance team provides oversight and reporting.`,
          objectives: [
            'Control AI-related spending',
            'Ensure transparent budget management',
            'Prevent budget overruns',
            'Enable financial planning and forecasting'
          ],
          scope: {
            appliesTo: ['faculty', 'admins'],
            departments: [],
            excludedUsers: []
          },
          rules: [
            {
              ruleId: 'BMP-001-R1',
              title: 'Budget Approval Process',
              description: 'Budget increases require proper approval workflow',
              mandatory: true,
              severity: 'high'
            }
          ],
          effectiveFrom: new Date(),
          reviewDue: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000), // 1 year
          owner: null,
          monitoring: {
            automated: true,
            frequency: 'daily',
            alertThresholds: {
              violationCount: 2,
              timeframe: 'monthly'
            }
          }
        }
      ];
      
      // Create policies
      const createdPolicies = await UniversityPolicy.insertMany(defaultPolicies);
      console.log(`Created ${createdPolicies.length} default policies`);
      
      // Create some sample audit logs to show system activity
      const sampleAuditLogs = [
        {
          action: 'system_config_changed',
          resource: 'System Configuration', 
          result: 'success',
          userEmail: 'system@extensionlabs.edu',
          userRole: 'system',
          details: 'Default compliance policies initialized',
          riskLevel: 'low'
        },
        {
          action: 'user_created',
          resource: 'User Management',
          result: 'success', 
          userEmail: 'system@extensionlabs.edu',
          userRole: 'system',
          details: 'System initialization completed successfully',
          riskLevel: 'low'
        }
      ];
      
      const createdLogs = await UniversityAudit.insertMany(sampleAuditLogs);
      console.log(`Created ${createdLogs.length} sample audit logs`);
      
    } else {
      console.log(`${existingPolicies} policies already exist, skipping initialization`);
    }
    
    console.log('Compliance data initialization completed');
    
  } catch (error) {
    console.error('Failed to initialize compliance data:', error);
    throw error;
  }
};

module.exports = { initializeComplianceData };