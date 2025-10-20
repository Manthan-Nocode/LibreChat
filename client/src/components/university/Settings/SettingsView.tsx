import React, { useState, useEffect } from 'react';
import { Save, RefreshCw, Settings, Shield, Database, Mail, Bell, Globe, Palette, Code, DollarSign, Users, AlertCircle, CheckCircle, Building } from 'lucide-react';
import { useToastContext } from '@librechat/client';
import { useExtensionLabsAPI } from '~/hooks/useUniversityAuth';
import { BusinessUnitAdmin } from '~/components/BusinessUnit';
import { cn } from '~/utils';

interface SettingsData {
  general: {
    organizationName: string;
    domain: string;
    timezone: string;
    language: string;
    sessionTimeout: number;
  };
  budget: {
    defaultMonthlyLimit: number;
    defaultDailyLimit: number;
    alertThreshold: number;
    autoRenewal: boolean;
    costPerToken: number;
  };
  access: {
    allowRegistration: boolean;
    requireApproval: boolean;
    defaultRole: string;
    maxUsersPerBusinessUnit: number;
    passwordPolicy: {
      minLength: number;
      requireSpecialChar: boolean;
      requireNumbers: boolean;
      expiryDays: number;
    };
  };
  notifications: {
    emailAlerts: boolean;
    budgetAlerts: boolean;
    securityAlerts: boolean;
    usageReports: boolean;
    reportFrequency: string;
    adminEmails: string[];
  };
  api: {
    rateLimit: number;
    maxTokensPerRequest: number;
    enableAPIKeys: boolean;
    logRetentionDays: number;
  };
  security: {
    enableTwoFactor: boolean;
    sessionExpiry: number;
    maxLoginAttempts: number;
    ipWhitelist: string[];
    auditLogLevel: string;
  };
}

export default function SettingsView() {
  const [data, setData] = useState<SettingsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [activeSection, setActiveSection] = useState<string>('general');
  const [hasChanges, setHasChanges] = useState(false);
  const { apiCall, isReady, authState } = useExtensionLabsAPI();

  useEffect(() => {
    if (isReady) {
      fetchSettings();
    }
  }, [isReady]);

  const fetchSettings = async () => {
    try {
      setLoading(true);
      
      if (!authState.isAuthenticated || !authState.token) {
        throw new Error('Authentication token not found');
      }
      
      if (!authState.hasAdminAccess) {
        throw new Error('Insufficient permissions');
      }
      
      // Use the real settings endpoint
      const response = await fetch(`/api/enterprise/admin/settings?_t=${Date.now()}`, {
        headers: {
          'Authorization': `Bearer ${authState.token}`,
          'Content-Type': 'application/json',
          'Cache-Control': 'no-cache, no-store, must-revalidate',
          'Pragma': 'no-cache',
          'Expires': '0'
        }
      });
      
      if (!response.ok) {
        if (response.status === 401) {
          throw new Error('Authentication expired. Please refresh the page.');
        } else if (response.status === 403) {
          throw new Error('Access denied. Insufficient permissions.');
        } else {
          throw new Error(`Server error: ${response.status} ${response.statusText}`);
        }
      }
      
      const result = await response.json();
      
      if (result.success && result.data) {
        // Ensure all required fields are defined with fallbacks
        const safeData: SettingsData = {
          general: {
            organizationName: result.data.general?.organizationName || '',
            domain: result.data.general?.domain || '',
            timezone: result.data.general?.timezone || 'America/New_York',
            language: result.data.general?.language || 'en',
            sessionTimeout: result.data.general?.sessionTimeout || 30,
          },
          budget: {
            defaultMonthlyLimit: result.data.budget?.defaultMonthlyLimit || 0,
            defaultDailyLimit: result.data.budget?.defaultDailyLimit || 0,
            alertThreshold: result.data.budget?.alertThreshold || 0.8,
            autoRenewal: result.data.budget?.autoRenewal || false,
            costPerToken: result.data.budget?.costPerToken || 0,
          },
          access: {
            allowRegistration: result.data.access?.allowRegistration || false,
            requireApproval: result.data.access?.requireApproval || false,
            defaultRole: result.data.access?.defaultRole || 'user',
            maxUsersPerBusinessUnit: result.data.access?.maxUsersPerBusinessUnit || 0,
            passwordPolicy: {
              minLength: result.data.access?.passwordPolicy?.minLength || 8,
              requireSpecialChar: result.data.access?.passwordPolicy?.requireSpecialChar || false,
              requireNumbers: result.data.access?.passwordPolicy?.requireNumbers || false,
              expiryDays: result.data.access?.passwordPolicy?.expiryDays || 90,
            },
          },
          notifications: {
            emailAlerts: result.data.notifications?.emailAlerts || false,
            budgetAlerts: result.data.notifications?.budgetAlerts || false,
            securityAlerts: result.data.notifications?.securityAlerts || false,
            usageReports: result.data.notifications?.usageReports || false,
            reportFrequency: result.data.notifications?.reportFrequency || 'weekly',
            adminEmails: result.data.notifications?.adminEmails || [],
          },
          api: {
            rateLimit: result.data.api?.rateLimit || 0,
            maxTokensPerRequest: result.data.api?.maxTokensPerRequest || 0,
            enableAPIKeys: result.data.api?.enableAPIKeys || false,
            logRetentionDays: result.data.api?.logRetentionDays || 90,
          },
          security: {
            enableTwoFactor: result.data.security?.enableTwoFactor || false,
            sessionExpiry: result.data.security?.sessionExpiry || 3600,
            maxLoginAttempts: result.data.security?.maxLoginAttempts || 5,
            ipWhitelist: result.data.security?.ipWhitelist || [],
            auditLogLevel: result.data.security?.auditLogLevel || 'info',
          },
        };
        setData(safeData);
      } else {
        throw new Error(result.message || 'Failed to fetch settings');
      }
    } catch (error) {
      console.error('Failed to fetch settings:', error);
      
      // Set empty settings structure instead of mock data
      setData({
        general: { organizationName: '', domain: '', timezone: '', language: '', sessionTimeout: 0 },
        budget: { defaultMonthlyLimit: 0, defaultDailyLimit: 0, alertThreshold: 0, autoRenewal: false, costPerToken: 0 },
        access: { 
          allowRegistration: false, 
          requireApproval: false, 
          defaultRole: '', 
          maxUsersPerBusinessUnit: 0,
          passwordPolicy: { minLength: 0, requireSpecialChar: false, requireNumbers: false, expiryDays: 0 }
        },
        notifications: { emailAlerts: false, budgetAlerts: false, securityAlerts: false, usageReports: false, reportFrequency: '', adminEmails: [] },
        api: { rateLimit: 0, maxTokensPerRequest: 0, enableAPIKeys: false, logRetentionDays: 0 },
        security: { enableTwoFactor: false, sessionExpiry: 0, maxLoginAttempts: 0, ipWhitelist: [], auditLogLevel: '' }
      });
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      if (!authState.isAuthenticated || !authState.token) {
        throw new Error('Authentication token not found');
      }
      
      if (!authState.hasAdminAccess) {
        throw new Error('Insufficient permissions');
      }
      
      const response = await fetch('/api/enterprise/admin/settings', {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${authState.token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ settings: data })
      });
      
      if (!response.ok) {
        if (response.status === 401) {
          throw new Error('Authentication expired. Please refresh the page.');
        } else if (response.status === 403) {
          throw new Error('Access denied. Insufficient permissions.');
        } else {
          throw new Error(`Server error: ${response.status} ${response.statusText}`);
        }
      }
      
      const result = await response.json();
      
      if (result.success) {
        setHasChanges(false);
        // Show success message
        console.log('Settings saved successfully');
      } else {
        throw new Error(result.message || 'Failed to save settings');
      }
    } catch (error) {
      console.error('Failed to save settings:', error);
      
      // No fallback data - use real database data only
    } finally {
      setSaving(false);
    }
  };

  const handleInputChange = (section: keyof SettingsData, field: string, value: any) => {
    if (!data) return;
    
    setData(prev => ({
      ...prev!,
      [section]: {
        ...prev![section],
        [field]: value
      }
    }));
    setHasChanges(true);
  };

  const sections = [
    { id: 'general', label: 'General', icon: Globe },
    { id: 'budget', label: 'Budget & Billing', icon: DollarSign },
    { id: 'access', label: 'Access Control', icon: Users },
    { id: 'businessUnits', label: 'Business Units', icon: Building },
    { id: 'notifications', label: 'Notifications', icon: Bell },
    { id: 'api', label: 'API Settings', icon: Database },
    { id: 'security', label: 'Security', icon: Shield }
  ];

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="text-center">
          <Settings className="mx-auto h-12 w-12 text-text-secondary mb-4" />
          <p className="text-text-primary">Failed to load settings</p>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto">
      <div className="flex h-full">
        {/* Sidebar */}
        <div className="w-64 bg-surface-primary border-r border-border-light p-4">
          <div className="mb-6">
            <h1 className="text-xl font-semibold text-text-primary">Settings</h1>
            <p className="text-sm text-text-secondary">Configure system preferences</p>
          </div>
          
          <nav className="space-y-1">
            {sections.map((section) => {
              const Icon = section.icon;
              return (
                <button
                  key={section.id}
                  onClick={() => setActiveSection(section.id)}
                  className={cn(
                    'flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors',
                    activeSection === section.id
                      ? 'bg-primary text-primary-foreground'
                      : 'text-text-secondary hover:bg-surface-hover hover:text-text-primary'
                  )}
                >
                  <Icon className="h-4 w-4" />
                  {section.label}
                </button>
              );
            })}
          </nav>

          {/* Save Button */}
          <div className="mt-8 pt-6 border-t border-border-light">
            <button
              onClick={handleSave}
              disabled={!hasChanges || saving}
              className={cn(
                'flex w-full items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors',
                hasChanges && !saving
                  ? 'bg-primary text-primary-foreground hover:bg-primary/90'
                  : 'bg-surface-hover text-text-secondary cursor-not-allowed'
              )}
            >
              {saving ? (
                <RefreshCw className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
            
            {hasChanges && (
              <div className="flex items-center gap-2 mt-2 text-xs text-yellow-600">
                <AlertCircle className="h-3 w-3" />
                Unsaved changes
              </div>
            )}
          </div>
        </div>

        {/* Main Content */}
        <div className="flex-1 p-6">
          {activeSection === 'general' && (
            <div className="space-y-6">
              <div>
                <h2 className="text-lg font-medium text-text-primary mb-4">General Settings</h2>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <label className="block text-sm font-medium text-text-primary mb-2">
                      Organization Name
                    </label>
                    <input
                      type="text"
                      value={data.general.organizationName}
                      onChange={(e) => handleInputChange('general', 'organizationName', e.target.value)}
                      className="w-full rounded-lg border border-border-light bg-surface-primary px-3 py-2 text-text-primary focus:border-primary focus:outline-none"
                    />
                  </div>
                  
                  <div>
                    <label className="block text-sm font-medium text-text-primary mb-2">
                      Domain
                    </label>
                    <input
                      type="text"
                      value={data.general.domain}
                      onChange={(e) => handleInputChange('general', 'domain', e.target.value)}
                      className="w-full rounded-lg border border-border-light bg-surface-primary px-3 py-2 text-text-primary focus:border-primary focus:outline-none"
                    />
                  </div>
                  
                  <div>
                    <label className="block text-sm font-medium text-text-primary mb-2">
                      Timezone
                    </label>
                    <select
                      value={data.general.timezone}
                      onChange={(e) => handleInputChange('general', 'timezone', e.target.value)}
                      className="w-full rounded-lg border border-border-light bg-surface-primary px-3 py-2 text-text-primary focus:border-primary focus:outline-none"
                    >
                      <option value="America/New_York">Eastern Time</option>
                      <option value="America/Chicago">Central Time</option>
                      <option value="America/Denver">Mountain Time</option>
                      <option value="America/Los_Angeles">Pacific Time</option>
                      <option value="Europe/London">GMT</option>
                    </select>
                  </div>
                  
                  <div>
                    <label className="block text-sm font-medium text-text-primary mb-2">
                      Session Timeout (minutes)
                    </label>
                    <input
                      type="number"
                      value={data.general.sessionTimeout}
                      onChange={(e) => handleInputChange('general', 'sessionTimeout', parseInt(e.target.value))}
                      className="w-full rounded-lg border border-border-light bg-surface-primary px-3 py-2 text-text-primary focus:border-primary focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeSection === 'budget' && (
            <div className="space-y-6">
              <div>
                <h2 className="text-lg font-medium text-text-primary mb-4">Budget & Billing Settings</h2>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <label className="block text-sm font-medium text-text-primary mb-2">
                      Default Monthly Limit ($)
                    </label>
                    <input
                      type="number"
                      value={data.budget.defaultMonthlyLimit}
                      onChange={(e) => handleInputChange('budget', 'defaultMonthlyLimit', parseFloat(e.target.value))}
                      className="w-full rounded-lg border border-border-light bg-surface-primary px-3 py-2 text-text-primary focus:border-primary focus:outline-none"
                    />
                  </div>
                  
                  <div>
                    <label className="block text-sm font-medium text-text-primary mb-2">
                      Default Daily Limit ($)
                    </label>
                    <input
                      type="number"
                      value={data.budget.defaultDailyLimit}
                      onChange={(e) => handleInputChange('budget', 'defaultDailyLimit', parseFloat(e.target.value))}
                      className="w-full rounded-lg border border-border-light bg-surface-primary px-3 py-2 text-text-primary focus:border-primary focus:outline-none"
                    />
                  </div>
                  
                  <div>
                    <label className="block text-sm font-medium text-text-primary mb-2">
                      Alert Threshold (%)
                    </label>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      value={data.budget.alertThreshold}
                      onChange={(e) => handleInputChange('budget', 'alertThreshold', parseInt(e.target.value))}
                      className="w-full rounded-lg border border-border-light bg-surface-primary px-3 py-2 text-text-primary focus:border-primary focus:outline-none"
                    />
                  </div>
                  
                  <div>
                    <label className="block text-sm font-medium text-text-primary mb-2">
                      Cost per Token ($)
                    </label>
                    <input
                      type="number"
                      step="0.000001"
                      value={data.budget.costPerToken}
                      onChange={(e) => handleInputChange('budget', 'costPerToken', parseFloat(e.target.value))}
                      className="w-full rounded-lg border border-border-light bg-surface-primary px-3 py-2 text-text-primary focus:border-primary focus:outline-none"
                    />
                  </div>
                </div>
                
                <div className="mt-6">
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={data.budget.autoRenewal}
                      onChange={(e) => handleInputChange('budget', 'autoRenewal', e.target.checked)}
                      className="rounded border border-border-light focus:ring-primary"
                    />
                    <span className="text-sm text-text-primary">Enable automatic budget renewal</span>
                  </label>
                </div>
              </div>
            </div>
          )}

          {activeSection === 'security' && (
            <div className="space-y-6">
              <div>
                <h2 className="text-lg font-medium text-text-primary mb-4">Security Settings</h2>
                
                <div className="space-y-6">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div>
                      <label className="block text-sm font-medium text-text-primary mb-2">
                        Session Expiry (hours)
                      </label>
                      <input
                        type="number"
                        value={data.security.sessionExpiry}
                        onChange={(e) => handleInputChange('security', 'sessionExpiry', parseInt(e.target.value))}
                        className="w-full rounded-lg border border-border-light bg-surface-primary px-3 py-2 text-text-primary focus:border-primary focus:outline-none"
                      />
                    </div>
                    
                    <div>
                      <label className="block text-sm font-medium text-text-primary mb-2">
                        Max Login Attempts
                      </label>
                      <input
                        type="number"
                        value={data.security.maxLoginAttempts}
                        onChange={(e) => handleInputChange('security', 'maxLoginAttempts', parseInt(e.target.value))}
                        className="w-full rounded-lg border border-border-light bg-surface-primary px-3 py-2 text-text-primary focus:border-primary focus:outline-none"
                      />
                    </div>
                  </div>
                  
                  <div className="space-y-4">
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={data.security.enableTwoFactor}
                        onChange={(e) => handleInputChange('security', 'enableTwoFactor', e.target.checked)}
                        className="rounded border border-border-light focus:ring-primary"
                      />
                      <span className="text-sm text-text-primary">Require two-factor authentication</span>
                    </label>
                  </div>
                  
                  <div>
                    <label className="block text-sm font-medium text-text-primary mb-2">
                      IP Whitelist (one per line)
                    </label>
                    <textarea
                      value={data.security.ipWhitelist.join('\n')}
                      onChange={(e) => handleInputChange('security', 'ipWhitelist', e.target.value.split('\n').filter(ip => ip.trim()))}
                      rows={4}
                      className="w-full rounded-lg border border-border-light bg-surface-primary px-3 py-2 text-text-primary focus:border-primary focus:outline-none"
                      placeholder="192.168.1.0/24&#10;10.0.0.0/8"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeSection === 'businessUnits' && (
            <BusinessUnitAdmin />
          )}

          {/* Add more sections as needed */}
          {['access', 'notifications', 'api'].includes(activeSection) && (
            <div className="space-y-6">
              <div>
                <h2 className="text-lg font-medium text-text-primary mb-4">
                  {sections.find(s => s.id === activeSection)?.label} Settings
                </h2>
                <div className="bg-surface-hover rounded-lg p-8 text-center">
                  <Settings className="mx-auto h-12 w-12 text-text-secondary mb-4" />
                  <p className="text-text-secondary">
                    {sections.find(s => s.id === activeSection)?.label} configuration panel coming soon...
                  </p>
                  <p className="text-xs text-text-secondary mt-2">
                    This section will include detailed settings for {sections.find(s => s.id === activeSection)?.label.toLowerCase()}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}