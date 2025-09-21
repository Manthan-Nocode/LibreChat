import React, { useState, useEffect } from 'react';
import { 
  CreditCard, 
  BarChart3, 
  Settings, 
  Calendar,
  DollarSign,
  Users,
  TrendingUp,
  Building2,
  Calculator,
  UserCheck,
  Check,
  CheckCircle,
  Activity,
  Zap,
  FileText,
  PiggyBank,
  AlertTriangle,
  RefreshCw,
  BarChart
} from 'lucide-react';
import { useAuthContext } from '~/hooks';
import { useToastContext } from '@librechat/client';

export default function SubscriptionView() {
  const [activeTab, setActiveTab] = useState('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [subscriptionData, setSubscriptionData] = useState<any>(null);
  
  const { token } = useAuthContext();
  const { showToast } = useToastContext();

  useEffect(() => {
    if (token) {
      fetchSubscriptionData();
    }
  }, [token]);

  const fetchSubscriptionData = async () => {
    try {
      setLoading(true);
      setError(null);

      if (!token) {
        throw new Error('Authentication token not found');
      }

      const response = await fetch(`/api/university/admin/subscription?_t=${Date.now()}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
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
          throw new Error('Access denied. Admin privileges required.');
        } else {
          throw new Error(`Server error: ${response.status}`);
        }
      }

      const result = await response.json();
      if (result.success && result.data) {
        setSubscriptionData(result.data);
      } else {
        throw new Error(result.message || 'Failed to fetch subscription data');
      }
    } catch (error: any) {
      console.error('Failed to fetch subscription data:', error);
      setError(error?.message || 'Failed to load subscription data');
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadInvoice = async (invoiceId: string) => {
    try {
      if (!token) {
        showToast({ message: 'Authentication required', status: 'error' });
        return;
      }

      const response = await fetch(`/api/university/admin/subscription/invoices/${invoiceId}/download?format=xlsx`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });

      if (!response.ok) {
        throw new Error('Failed to download invoice');
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${invoiceId}.xlsx`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);

      showToast({ message: 'Invoice downloaded successfully', status: 'success' });
    } catch (error: any) {
      showToast({ message: `Download failed: ${error.message}`, status: 'error' });
    }
  };

  const tabs = [
    { id: 'overview', label: 'Overview', icon: BarChart },
    { id: 'plans', label: 'Plans', icon: CreditCard },
    { id: 'budget', label: 'Budget', icon: DollarSign },
    { id: 'billing', label: 'Billing', icon: Calendar },
    { id: 'usage', label: 'Usage', icon: Activity },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const renderTabContent = () => {
    switch (activeTab) {
      case 'overview':
        return <OverviewTab subscriptionData={subscriptionData} />;
      case 'plans':
        return <PlansTab subscriptionData={subscriptionData} />;
      case 'budget':
        return <BudgetTab subscriptionData={subscriptionData} />;
      case 'billing':
        return <BillingTab subscriptionData={subscriptionData} onDownloadInvoice={handleDownloadInvoice} />;
      case 'usage':
        return <UsageTab subscriptionData={subscriptionData} />;
      case 'settings':
        return <SettingsTab subscriptionData={subscriptionData} />;
      default:
        return <OverviewTab subscriptionData={subscriptionData} />;
    }
  };

  if (loading) {
    return (
      <div className="p-6">
        <div className="flex h-64 items-center justify-center">
          <div className="text-center">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto mb-4"></div>
            <p>Loading financial data...</p>
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-6">
        <div className="text-center py-8">
          <p className="text-red-600 mb-4">Error loading financial data: {error}</p>
          <button
            onClick={fetchSubscriptionData}
            className="px-4 py-2 border border-gray-300 rounded-md hover:bg-gray-50"
          >
            Try Again
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6">
      <div className="mb-6">
        <h2 className="text-2xl font-bold text-text-primary mb-2">Financial Management</h2>
        <p className="text-text-secondary">
          Manage university subscriptions, billing, and financial planning
        </p>
      </div>

      {/* Tab Navigation */}
      <div className="border-b border-border-light mb-6">
        <nav className="flex space-x-8">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 py-2 px-1 border-b-2 font-medium text-sm transition-colors ${
                  activeTab === tab.id
                    ? 'border-blue-500 text-blue-600 dark:text-blue-400'
                    : 'border-transparent text-text-secondary hover:text-text-primary hover:border-border-medium'
                }`}
              >
                <Icon className="h-4 w-4" />
                {tab.label}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Tab Content */}
      {renderTabContent()}
    </div>
  );
}

// Plans Tab Component
function PlansTab({ subscriptionData }: { subscriptionData: any }) {
  const plans = [
    {
      name: 'Basic',
      price: 25,
      color: 'green',
      features: ['Basic AI Access', 'Standard Support', '50 Requests/Day', 'Email Support']
    },
    {
      name: 'Pro',
      price: 45,
      color: 'blue',
      features: ['Advanced AI Models', 'Priority Support', '200 Requests/Day', 'Chat Support', 'Custom Integrations'],
      popular: true
    },
    {
      name: 'Enterprise',
      price: 75,
      color: 'purple',
      features: ['All AI Models', '24/7 Support', 'Unlimited Requests', 'Dedicated Account Manager', 'Custom Development', 'SLA Guarantee']
    }
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {plans.map((plan) => (
          <div key={plan.name} className={`relative bg-surface-primary border rounded-lg p-6 ${plan.popular ? 'border-blue-500' : 'border-border-light'}`}>
            {plan.popular && (
              <div className="absolute -top-4 left-1/2 transform -translate-x-1/2">
                <span className="bg-blue-500 text-white px-4 py-1 rounded-full text-sm font-medium">Most Popular</span>
              </div>
            )}
            <div className="text-center mb-6">
              <h3 className="text-xl font-bold text-text-primary mb-2">{plan.name}</h3>
              <div className="text-3xl font-bold text-text-primary">€{plan.price}</div>
              <div className="text-text-secondary text-sm">per user/month</div>
            </div>
            <ul className="space-y-3 mb-6">
              {plan.features.map((feature) => (
                <li key={feature} className="flex items-center text-sm">
                  <Check className="h-4 w-4 text-green-500 mr-3" />
                  <span className="text-text-primary">{feature}</span>
                </li>
              ))}
            </ul>
            <button 
              className={`w-full py-2 px-4 rounded-lg font-medium transition-colors ${
                plan.popular 
                  ? 'bg-blue-500 text-white hover:bg-blue-600' 
                  : 'border border-border-light text-text-primary hover:bg-surface-secondary'
              }`}
            >
              {subscriptionData?.currentPlan === plan.name.toLowerCase() ? 'Current Plan' : 'Upgrade'}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

// Budget Tab Component
function BudgetTab({ subscriptionData }: { subscriptionData: any }) {
  const currentMonthCost = subscriptionData ? subscriptionData.totalUsers * 45 : 6750;
  const annualCost = currentMonthCost * 12;
  const annualSavings = annualCost * 0.2;

  return (
    <div className="space-y-6">
      {/* Budget Overview */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-surface-primary border border-border-light rounded-lg p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-text-primary">Monthly Budget</h3>
            <TrendingUp className="h-5 w-5 text-green-500" />
          </div>
          <div className="text-2xl font-bold text-text-primary mb-2">€{currentMonthCost.toLocaleString()}</div>
          <p className="text-text-secondary text-sm">Current month spending</p>
        </div>

        <div className="bg-surface-primary border border-border-light rounded-lg p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-text-primary">Annual Projection</h3>
            <Calendar className="h-5 w-5 text-blue-500" />
          </div>
          <div className="text-2xl font-bold text-text-primary mb-2">€{annualCost.toLocaleString()}</div>
          <p className="text-text-secondary text-sm">12-month projection</p>
        </div>

        <div className="bg-surface-primary border border-border-light rounded-lg p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-text-primary">Potential Savings</h3>
            <PiggyBank className="h-5 w-5 text-purple-500" />
          </div>
          <div className="text-2xl font-bold text-green-600 mb-2">€{annualSavings.toLocaleString()}</div>
          <p className="text-text-secondary text-sm">Annual billing discount</p>
        </div>
      </div>

      {/* Budget Breakdown Chart */}
      <div className="bg-surface-primary border border-border-light rounded-lg p-6">
        <h3 className="text-lg font-semibold text-text-primary mb-4">Cost Breakdown by Department</h3>
        <div className="space-y-4">
          {subscriptionData?.departments?.map((dept: any) => {
            const percentage = (dept.userCount / subscriptionData.totalUsers) * 100;
            return (
              <div key={dept.id} className="space-y-2">
                <div className="flex justify-between">
                  <span className="text-text-primary font-medium">{dept.name}</span>
                  <span className="text-text-secondary">€{(dept.userCount * 45).toLocaleString()}</span>
                </div>
                <div className="w-full bg-surface-secondary rounded-full h-2">
                  <div 
                    className="bg-blue-500 h-2 rounded-full" 
                    style={{ width: `${percentage}%` }}
                  ></div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// Billing Tab Component
function BillingTab({ subscriptionData, onDownloadInvoice }: { subscriptionData: any; onDownloadInvoice: (invoiceId: string) => Promise<void>; }) {
  const recentInvoices = [
    { id: 'INV-2024-001', date: '2024-01-01', amount: 6750, status: 'paid' },
    { id: 'INV-2023-012', date: '2023-12-01', amount: 6750, status: 'paid' },
    { id: 'INV-2023-011', date: '2023-11-01', amount: 6750, status: 'paid' },
  ];

  return (
    <div className="space-y-6">
      {/* Billing Overview */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-surface-primary border border-border-light rounded-lg p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-text-primary">Next Billing</h3>
            <Calendar className="h-5 w-5 text-blue-500" />
          </div>
          <div className="text-2xl font-bold text-text-primary mb-2">Feb 1, 2024</div>
          <p className="text-text-secondary text-sm">€{subscriptionData?.totalUsers ? subscriptionData.totalUsers * 45 : 6750} due</p>
        </div>

        <div className="bg-surface-primary border border-border-light rounded-lg p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-text-primary">Payment Method</h3>
            <CreditCard className="h-5 w-5 text-green-500" />
          </div>
          <div className="text-lg font-medium text-text-primary mb-2">•••• 4242</div>
          <p className="text-text-secondary text-sm">Visa ending in 4242</p>
        </div>

        <div className="bg-surface-primary border border-border-light rounded-lg p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-text-primary">Billing Status</h3>
            <CheckCircle className="h-5 w-5 text-green-500" />
          </div>
          <div className="text-lg font-medium text-green-600 mb-2">Current</div>
          <p className="text-text-secondary text-sm">All payments up to date</p>
        </div>
      </div>

      {/* Recent Invoices */}
      <div className="bg-surface-primary border border-border-light rounded-lg p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-text-primary">Recent Invoices</h3>
          <button className="text-blue-500 hover:text-blue-600 text-sm">View All</button>
        </div>
        <div className="space-y-4">
          {recentInvoices.map((invoice) => (
            <div key={invoice.id} className="flex items-center justify-between p-4 bg-surface-secondary rounded-lg">
              <div className="flex items-center gap-4">
                <FileText className="h-5 w-5 text-text-secondary" />
                <div>
                  <p className="font-medium text-text-primary">{invoice.id}</p>
                  <p className="text-sm text-text-secondary">{new Date(invoice.date).toLocaleDateString()}</p>
                </div>
              </div>
              <div className="flex items-center gap-4">
                <span className="font-medium text-text-primary">€{invoice.amount.toLocaleString()}</span>
                <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                  invoice.status === 'paid' ? 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400' : 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400'
                }`}>
                  {invoice.status}
                </span>
                <button 
                  className="text-blue-500 hover:text-blue-600 text-sm"
                  onClick={() => onDownloadInvoice(invoice.id)}
                >
                  Download
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// Usage Tab Component
function UsageTab({ subscriptionData }: { subscriptionData: any }) {
  return (
    <div className="space-y-6">
      {/* Usage Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        <div className="bg-surface-primary border border-border-light rounded-lg p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-medium text-text-secondary">Total Requests</h3>
            <Activity className="h-4 w-4 text-blue-500" />
          </div>
          <div className="text-2xl font-bold text-text-primary">24,567</div>
          <p className="text-text-secondary text-sm mt-1">This month</p>
        </div>

        <div className="bg-surface-primary border border-border-light rounded-lg p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-medium text-text-secondary">Active Users</h3>
            <Users className="h-4 w-4 text-green-500" />
          </div>
          <div className="text-2xl font-bold text-text-primary">{subscriptionData?.totalUsers || 150}</div>
          <p className="text-text-secondary text-sm mt-1">Daily average</p>
        </div>

        <div className="bg-surface-primary border border-border-light rounded-lg p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-medium text-text-secondary">Peak Usage</h3>
            <TrendingUp className="h-4 w-4 text-orange-500" />
          </div>
          <div className="text-2xl font-bold text-text-primary">89%</div>
          <p className="text-text-secondary text-sm mt-1">Capacity used</p>
        </div>

        <div className="bg-surface-primary border border-border-light rounded-lg p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-medium text-text-secondary">API Calls</h3>
            <Zap className="h-4 w-4 text-purple-500" />
          </div>
          <div className="text-2xl font-bold text-text-primary">1.2M</div>
          <p className="text-text-secondary text-sm mt-1">This month</p>
        </div>
      </div>

      {/* Usage by Department */}
      <div className="bg-surface-primary border border-border-light rounded-lg p-6">
        <h3 className="text-lg font-semibold text-text-primary mb-4">Usage by Department</h3>
        <div className="space-y-4">
          {subscriptionData?.departments?.map((dept: any) => {
            const usage = Math.floor(Math.random() * 100);
            return (
              <div key={dept.id} className="flex items-center justify-between p-4 bg-surface-secondary rounded-lg">
                <div className="flex items-center gap-3">
                  <Building2 className="h-5 w-5 text-text-secondary" />
                  <div>
                    <p className="font-medium text-text-primary">{dept.name}</p>
                    <p className="text-sm text-text-secondary">{dept.userCount} users</p>
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <div className="text-right">
                    <p className="font-medium text-text-primary">{(usage * 100).toLocaleString()} requests</p>
                    <p className="text-sm text-text-secondary">{usage}% of quota</p>
                  </div>
                  <div className="w-16 bg-surface-primary rounded-full h-2">
                    <div 
                      className={`h-2 rounded-full ${usage > 80 ? 'bg-red-500' : usage > 60 ? 'bg-yellow-500' : 'bg-green-500'}`}
                      style={{ width: `${usage}%` }}
                    ></div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// Settings Tab Component
function SettingsTab({ subscriptionData }: { subscriptionData: any }) {
  return (
    <div className="space-y-6">
      {/* Billing Settings */}
      <div className="bg-surface-primary border border-border-light rounded-lg p-6">
        <h3 className="text-lg font-semibold text-text-primary mb-4">Billing Settings</h3>
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="font-medium text-text-primary">Billing Frequency</p>
              <p className="text-sm text-text-secondary">How often you're billed</p>
            </div>
            <select className="border border-border-light rounded-lg px-3 py-2 bg-surface-primary text-text-primary">
              <option>Monthly</option>
              <option>Annual (20% discount)</option>
            </select>
          </div>

          <div className="flex items-center justify-between">
            <div>
              <p className="font-medium text-text-primary">Auto-renewal</p>
              <p className="text-sm text-text-secondary">Automatically renew subscription</p>
            </div>
            <input type="checkbox" defaultChecked className="toggle" />
          </div>

          <div className="flex items-center justify-between">
            <div>
              <p className="font-medium text-text-primary">Billing Notifications</p>
              <p className="text-sm text-text-secondary">Email notifications for billing</p>
            </div>
            <input type="checkbox" defaultChecked className="toggle" />
          </div>
        </div>
      </div>

      {/* Usage Settings */}
      <div className="bg-surface-primary border border-border-light rounded-lg p-6">
        <h3 className="text-lg font-semibold text-text-primary mb-4">Usage Settings</h3>
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="font-medium text-text-primary">Usage Alerts</p>
              <p className="text-sm text-text-secondary">Alert when reaching usage limits</p>
            </div>
            <input type="checkbox" defaultChecked className="toggle" />
          </div>

          <div className="flex items-center justify-between">
            <div>
              <p className="font-medium text-text-primary">Alert Threshold</p>
              <p className="text-sm text-text-secondary">Percentage of quota to trigger alerts</p>
            </div>
            <select className="border border-border-light rounded-lg px-3 py-2 bg-surface-primary text-text-primary">
              <option>80%</option>
              <option>90%</option>
              <option>95%</option>
            </select>
          </div>
        </div>
      </div>

      {/* Danger Zone */}
      <div className="bg-red-50 border border-red-200 rounded-lg p-6 dark:bg-red-900/20 dark:border-red-800">
        <h3 className="text-lg font-semibold text-red-800 dark:text-red-400 mb-4">Danger Zone</h3>
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="font-medium text-red-800 dark:text-red-400">Cancel Subscription</p>
              <p className="text-sm text-red-600 dark:text-red-300">Permanently cancel your university subscription</p>
            </div>
            <button className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700">
              Cancel Plan
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// Overview Tab Component
function OverviewTab({ subscriptionData }: { subscriptionData: any }) {
  return (
    <div className="space-y-6">
      {/* Current Plan Card */}
      <div className="bg-surface-primary border border-border-light rounded-lg p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-text-primary">University Subscription Overview</h3>
          <span className="px-3 py-1 bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200 rounded-full text-sm font-medium">
            Active
          </span>
        </div>
        {subscriptionData ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <p className="text-sm text-text-secondary">Current Plan</p>
              <p className="text-xl font-bold text-text-primary">
                {subscriptionData.currentPlan === 'pro' ? '🔵 Pro' : subscriptionData.currentPlan === 'basic' ? '🟢 Basic' : '🟣 Enterprise'}
              </p>
              <p className="text-sm text-text-secondary">
                €{subscriptionData.currentPlan === 'pro' ? '45' : subscriptionData.currentPlan === 'basic' ? '25' : '75'}/user/month
              </p>
            </div>
            <div>
              <p className="text-sm text-text-secondary">Total Users</p>
              <p className="text-xl font-bold text-text-primary">{subscriptionData.totalUsers}</p>
            </div>
            <div>
              <p className="text-sm text-text-secondary">Monthly Cost</p>
              <p className="text-xl font-bold text-text-primary">
                €{(subscriptionData.totalUsers * (subscriptionData.currentPlan === 'pro' ? 45 : subscriptionData.currentPlan === 'basic' ? 25 : 75)).toLocaleString()}
              </p>
            </div>
          </div>
        ) : (
          <p>No subscription data available</p>
        )}
      </div>

      {/* Quick Stats */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-surface-primary border border-border-light rounded-lg p-4">
          <div className="flex items-center justify-between mb-2">
            <DollarSign className="h-5 w-5 text-purple-500" />
          </div>
          <div>
            <p className="text-2xl font-bold text-text-primary">€{subscriptionData ? (subscriptionData.totalUsers * 45).toLocaleString() : '6,750'}</p>
            <p className="text-sm text-text-secondary">Monthly Cost</p>
            <p className="text-xs text-text-secondary mt-1">current monthly bill</p>
          </div>
        </div>
        
        <div className="bg-surface-primary border border-border-light rounded-lg p-4">
          <div className="flex items-center justify-between mb-2">
            <Calendar className="h-5 w-5 text-green-500" />
          </div>
          <div>
            <p className="text-2xl font-bold text-text-primary">€{subscriptionData ? Math.round(subscriptionData.totalUsers * 45 * 12 * 0.8 / 12).toLocaleString() : '5,400'}/mo</p>
            <p className="text-sm text-text-secondary">Annual Savings</p>
            <p className="text-xs text-text-secondary mt-1">save 20% annually</p>
          </div>
        </div>
        
        <div className="bg-surface-primary border border-border-light rounded-lg p-4">
          <div className="flex items-center justify-between mb-2">
            <Users className="h-5 w-5 text-blue-500" />
          </div>
          <div>
            <p className="text-2xl font-bold text-text-primary">{subscriptionData?.totalUsers || 150}</p>
            <p className="text-sm text-text-secondary">Total Users</p>
            <p className="text-xs text-text-secondary mt-1">across all departments</p>
          </div>
        </div>
        
        <div className="bg-surface-primary border border-border-light rounded-lg p-4">
          <div className="flex items-center justify-between mb-2">
            <Building2 className="h-5 w-5 text-orange-500" />
          </div>
          <div>
            <p className="text-2xl font-bold text-text-primary">{subscriptionData?.departments?.length || 4}</p>
            <p className="text-sm text-text-secondary">Departments</p>
            <p className="text-xs text-text-secondary mt-1">active departments</p>
          </div>
        </div>
      </div>

      {/* Department Breakdown */}
      {subscriptionData && subscriptionData.departments && (
        <div className="bg-surface-primary border border-border-light rounded-lg p-6">
          <h3 className="text-lg font-semibold text-text-primary mb-4">Department Cost Breakdown</h3>
          <div className="space-y-4">
            {subscriptionData.departments.map((dept: any) => {
              const pricePerUser = subscriptionData.currentPlan === 'pro' ? 45 : subscriptionData.currentPlan === 'basic' ? 25 : 75;
              const deptCost = dept.userCount * pricePerUser;
              const percentage = subscriptionData.totalUsers > 0 ? (dept.userCount / subscriptionData.totalUsers) * 100 : 0;
              
              return (
                <div key={dept.id} className="flex items-center justify-between p-4 bg-surface-secondary rounded-lg">
                  <div className="flex items-center gap-3">
                    <Building2 className="h-5 w-5 text-text-secondary" />
                    <div>
                      <p className="font-medium text-text-primary">{dept.name}</p>
                      <p className="text-sm text-text-secondary">{dept.userCount} users ({percentage.toFixed(1)}%)</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="font-medium text-text-primary">€{deptCost.toLocaleString()}/month</p>
                    <p className="text-sm text-text-secondary">€{pricePerUser}/user</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
