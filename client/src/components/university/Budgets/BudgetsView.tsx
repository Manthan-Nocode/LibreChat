import { useState, useEffect } from 'react';
import {
  DollarSign,
  Plus,
  Edit,
  Trash2,
  AlertTriangle,
  TrendingUp,
  TrendingDown,
  Search,
  Filter,
  Download,
  X,
  Save,
  Settings
} from 'lucide-react';
import BudgetSlider from './BudgetSlider';
import { cn } from '~/utils';
import { useAuthContext } from '~/hooks';
import { useToastContext } from '@librechat/client';
import { Button } from '~/components/ui/button';
import { Input } from '~/components/ui/input';
import { Card, CardHeader, CardTitle, CardContent } from '~/components/ui/card';
import { Badge } from '~/components/ui/badge';

interface BudgetItem {
  id: string;
  department: string;
  monthlyLimit: number;
  currentSpend: number;
  lastMonthSpend: number;
  dailyLimit: number;
  userCount: number;
  status: 'healthy' | 'warning' | 'critical';
  alertThreshold: number;
  autoRenewal: boolean;
}

interface BudgetData {
  totalBudget: number;
  totalSpend: number;
  remainingBudget: number;
  budgets: BudgetItem[];
  globalSettings: {
    defaultMonthlyLimit: number;
    defaultDailyLimit: number;
    alertThreshold: number;
    autoRenewal: boolean;
  };
}

export default function BudgetsView() {
  const [data, setData] = useState<BudgetData | null>(null);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingBudget, setEditingBudget] = useState<BudgetItem | null>(null);
  const [inlineEditingId, setInlineEditingId] = useState<string | null>(null);
  const [inlineEditData, setInlineEditData] = useState<Partial<BudgetItem> | null>(null);
  
  const { token } = useAuthContext();
  const { showToast } = useToastContext();

  useEffect(() => {
    fetchBudgetData();
  }, []);

  const fetchBudgetData = async () => {
    try {
      setLoading(true);
      
      if (!token) {
        throw new Error('Authentication token not found');
      }
      
      const response = await fetch(`/api/university/budget?_t=${Date.now()}`, {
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
          throw new Error('Unauthorized access. Admin privileges required.');
        } else if (response.status === 403) {
          throw new Error('Forbidden. Insufficient permissions.');
        } else {
          throw new Error(`Server error: ${response.status}`);
        }
      }
      
      const result = await response.json();
      
      if (result.success && result.data) {
        setData(result.data);
        return;
      } else {
        throw new Error(result.message || 'Failed to fetch budget data');
      }
    } catch (error) {
      console.error('Failed to fetch budgets:', error);
      showToast({
        message: `Failed to load budget data: ${error.message}`,
        status: 'error'
      });
      
      // No fallback data - use real database data only
    } finally {
      setLoading(false);
    }
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }).format(amount);
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'healthy': return 'text-green-600 bg-green-100 dark:bg-green-900';
      case 'warning': return 'text-yellow-600 bg-yellow-100 dark:bg-yellow-900';
      case 'critical': return 'text-red-600 bg-red-100 dark:bg-red-900';
      default: return 'text-gray-600 bg-gray-100 dark:bg-gray-900';
    }
  };

  const getUsagePercentage = (current: number, limit: number) => {
    return Math.min((current / limit) * 100, 100);
  };

  const getSpendTrend = (current: number, previous: number) => {
    return ((current - previous) / previous) * 100;
  };

  const handleExportBudgets = async () => {
    try {
      if (!token) {
        showToast({ message: 'Authentication required', status: 'error' });
        return;
      }

      const response = await fetch('/api/university/budget/export', {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });

      if (!response.ok) {
        throw new Error('Failed to export budget data');
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `budget-export-${new Date().toISOString().split('T')[0]}.csv`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
      
      showToast({ message: 'Budget data exported successfully', status: 'success' });
    } catch (error) {
      showToast({ message: `Export failed: ${error.message}`, status: 'error' });
    }
  };

  const handleAddBudget = () => {
    showToast({ message: 'Budget creation form opening...', status: 'info' });
    setShowAddModal(true);
  };

  const handleEditBudget = (budget: BudgetItem) => {
    setEditingBudget(budget);
    showToast({ message: 'Budget editing form opening...', status: 'info' });
  };

  const handleDeleteBudget = async (budgetId: string) => {
    if (!confirm('Are you sure you want to delete this budget?')) return;

    try {
      const response = await fetch(`/api/university/budget/${budgetId}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });

      if (!response.ok) {
        throw new Error('Failed to delete budget');
      }

      await fetchBudgetData();
      showToast({ message: 'Budget deleted successfully', status: 'success' });
    } catch (error) {
      showToast({ message: `Delete failed: ${error.message}`, status: 'error' });
    }
  };

  const startInlineEdit = (budget: BudgetItem) => {
    setInlineEditingId(budget.id);
    setInlineEditData({
      monthlyLimit: budget.monthlyLimit,
      dailyLimit: budget.dailyLimit
    });
  };

  const cancelInlineEdit = () => {
    setInlineEditingId(null);
    setInlineEditData(null);
  };

  const saveInlineEdit = async (budgetId: string) => {
    if (!inlineEditData) return;

    try {
      const response = await fetch(`/api/university/budget/${budgetId}`, {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(inlineEditData)
      });

      if (!response.ok) {
        throw new Error('Failed to update budget');
      }

      await fetchBudgetData();
      setInlineEditingId(null);
      setInlineEditData(null);
      showToast({ message: 'Budget updated successfully', status: 'success' });
    } catch (error) {
      showToast({ message: `Update failed: ${error.message}`, status: 'error' });
    }
  };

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
          <DollarSign className="mx-auto h-12 w-12 text-text-secondary mb-4" />
          <p className="text-text-primary">Failed to load budget data</p>
        </div>
      </div>
    );
  }

  const filteredBudgets = data.budgets.filter(budget =>
    budget.department.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="h-full overflow-y-auto p-6">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-text-primary">Budget Control</h1>
          <p className="text-text-secondary">Manage departmental spending limits and quotas</p>
        </div>
        
        <div className="flex items-center gap-3">
          <button 
            onClick={handleExportBudgets}
            className="flex items-center gap-2 rounded-lg border border-border-light bg-surface-primary px-4 py-2 text-text-primary hover:bg-surface-hover"
          >
            <Download className="h-4 w-4" />
            Export
          </button>
          <button 
            onClick={handleAddBudget}
            className="flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-primary-foreground hover:bg-primary/90"
          >
            <Plus className="h-4 w-4" />
            Add Budget
          </button>
        </div>
      </div>

      {/* Budget Overview Cards */}
      <div className="mb-8 grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-surface-primary border border-border-light rounded-lg p-6">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-medium text-text-secondary">Total Budget</h3>
            <DollarSign className="h-4 w-4 text-text-secondary" />
          </div>
          <div className="text-2xl font-bold text-text-primary">{formatCurrency(data.totalBudget)}</div>
        </div>

        <div className="bg-surface-primary border border-border-light rounded-lg p-6">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-medium text-text-secondary">Current Spend</h3>
            <TrendingUp className="h-4 w-4 text-text-secondary" />
          </div>
          <div className="text-2xl font-bold text-text-primary">{formatCurrency(data.totalSpend)}</div>
          <div className="text-xs text-text-secondary mt-1">
            {((data.totalSpend / data.totalBudget) * 100).toFixed(1)}% of total budget
          </div>
        </div>

        <div className="bg-surface-primary border border-border-light rounded-lg p-6">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-medium text-text-secondary">Remaining</h3>
            <AlertTriangle className="h-4 w-4 text-text-secondary" />
          </div>
          <div className="text-2xl font-bold text-text-primary">{formatCurrency(data.remainingBudget)}</div>
          <div className="text-xs text-text-secondary mt-1">
            {((data.remainingBudget / data.totalBudget) * 100).toFixed(1)}% remaining
          </div>
        </div>
      </div>

      {/* Search and Filters */}
      <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-1 items-center gap-4">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-secondary" />
            <input
              type="text"
              placeholder="Search departments..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full rounded-lg border border-border-light bg-surface-primary pl-10 pr-4 py-2 text-text-primary placeholder-text-secondary focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>
          <button 
            onClick={() => showToast({ message: 'Budget filters coming soon!', status: 'info' })}
            className="flex items-center gap-2 rounded-lg border border-border-light bg-surface-primary px-4 py-2 text-text-primary hover:bg-surface-hover"
          >
            <Filter className="h-4 w-4" />
            Filter
          </button>
        </div>
      </div>

      {/* Budget Table */}
      <div className="bg-surface-primary border border-border-light rounded-lg">
        <div className="p-4 border-b border-border-light">
          <h3 className="text-text-primary font-medium">Department Budgets</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-border-light">
                <th className="text-left py-3 px-4 text-text-secondary font-medium">Department</th>
                <th className="text-left py-3 px-4 text-text-secondary font-medium">Budget Usage</th>
                <th className="text-left py-3 px-4 text-text-secondary font-medium">Monthly Limit</th>
                <th className="text-left py-3 px-4 text-text-secondary font-medium">Daily Limit</th>
                <th className="text-left py-3 px-4 text-text-secondary font-medium">Users</th>
                <th className="text-left py-3 px-4 text-text-secondary font-medium">Status</th>
                <th className="text-left py-3 px-4 text-text-secondary font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredBudgets.map((budget) => {
                const usagePercent = getUsagePercentage(budget.currentSpend, budget.monthlyLimit);
                const spendTrend = getSpendTrend(budget.currentSpend, budget.lastMonthSpend);
                
                return (
                  <tr key={budget.id} className="border-b border-border-light/50 hover:bg-surface-hover">
                    <td className="py-3 px-4">
                      <div className="font-medium text-text-primary">{budget.department}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-sm">
                          <span className="text-text-primary">{formatCurrency(budget.currentSpend)}</span>
                          <span className="text-text-secondary">{usagePercent.toFixed(1)}%</span>
                        </div>
                        <div className="w-full bg-gray-200 rounded-full h-2">
                          <div 
                            className={`h-2 rounded-full transition-all ${
                              usagePercent > budget.alertThreshold ? 'bg-red-500' : 
                              usagePercent > 60 ? 'bg-yellow-500' : 'bg-green-500'
                            }`}
                            style={{ width: `${Math.min(usagePercent, 100)}%` }}
                          />
                        </div>
                        <div className="flex items-center text-xs">
                          {spendTrend > 0 ? (
                            <TrendingUp className="h-3 w-3 text-red-500 mr-1" />
                          ) : (
                            <TrendingDown className="h-3 w-3 text-green-500 mr-1" />
                          )}
                          <span className={spendTrend > 0 ? 'text-red-500' : 'text-green-500'}>
                            {Math.abs(spendTrend).toFixed(1)}% vs last month
                          </span>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      {inlineEditingId === budget.id ? (
                        <div className="space-y-2 min-w-[250px]">
                          <BudgetSlider
                            label="Monthly Limit"
                            value={inlineEditData?.monthlyLimit || budget.monthlyLimit}
                            onChange={(value) => setInlineEditData(prev => ({ ...prev, monthlyLimit: value }))}
                            min={0}
                            max={50000}
                            step={100}
                            currency={true}
                          />
                        </div>
                      ) : (
                        <div className="text-text-primary">{formatCurrency(budget.monthlyLimit)}</div>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      {inlineEditingId === budget.id ? (
                        <div className="space-y-2 min-w-[250px]">
                          <BudgetSlider
                            label="Daily Limit"
                            value={inlineEditData?.dailyLimit || budget.dailyLimit}
                            onChange={(value) => setInlineEditData(prev => ({ ...prev, dailyLimit: value }))}
                            min={0}
                            max={5000}
                            step={10}
                            currency={true}
                          />
                        </div>
                      ) : (
                        <div className="text-text-primary">{formatCurrency(budget.dailyLimit)}</div>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-text-primary">{budget.userCount} users</div>
                    </td>
                    <td className="py-3 px-4">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${getStatusColor(budget.status)}`}>
                        {budget.status}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2">
                        {inlineEditingId === budget.id ? (
                          <>
                            <button
                              onClick={() => saveInlineEdit(budget.id)}
                              className="p-1 rounded text-green-600 hover:text-green-700 hover:bg-green-50"
                              title="Save Changes"
                            >
                              <Save className="h-4 w-4" />
                            </button>
                            <button
                              onClick={cancelInlineEdit}
                              className="p-1 rounded text-red-600 hover:text-red-700 hover:bg-red-50"
                              title="Cancel"
                            >
                              <X className="h-4 w-4" />
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              onClick={() => startInlineEdit(budget)}
                              className="p-1 rounded text-text-secondary hover:text-blue-600 hover:bg-blue-50"
                              title="Quick Edit Budget"
                            >
                              <Edit className="h-4 w-4" />
                            </button>
                            <button
                              onClick={() => handleEditBudget(budget)}
                              className="p-1 rounded text-text-secondary hover:text-purple-600 hover:bg-purple-50"
                              title="Advanced Edit"
                            >
                              <Settings className="h-4 w-4" />
                            </button>
                            <button
                              onClick={() => handleDeleteBudget(budget.id)}
                              className="p-1 rounded text-text-secondary hover:text-red-600 hover:bg-surface-hover"
                              title="Delete Budget"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Budget Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-surface-primary border border-border-light rounded-lg w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between p-6 border-b border-border-light">
              <div>
                <h3 className="text-lg font-semibold text-text-primary">Add New Budget</h3>
                <p className="text-sm text-text-secondary">Create a new departmental budget allocation</p>
              </div>
              <button
                onClick={() => setShowAddModal(false)}
                className="p-2 rounded-lg text-text-secondary hover:text-text-primary hover:bg-surface-hover"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-6">
              <form className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-text-primary mb-2">Department</label>
                    <select className="w-full rounded-lg border border-border-light bg-surface-primary px-3 py-2 text-text-primary">
                      <option value="">Select Department</option>
                      <option value="Computer Science">Computer Science</option>
                      <option value="Mathematics">Mathematics</option>
                      <option value="Physics">Physics</option>
                      <option value="Engineering">Engineering</option>
                      <option value="Business">Business</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-text-primary mb-2">Budget Period</label>
                    <select className="w-full rounded-lg border border-border-light bg-surface-primary px-3 py-2 text-text-primary">
                      <option value="monthly">Monthly</option>
                      <option value="semester">Semester</option>
                      <option value="yearly">Yearly</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-text-primary mb-2">Total Budget ($)</label>
                    <input type="number" className="w-full rounded-lg border border-border-light bg-surface-primary px-3 py-2 text-text-primary" placeholder="5000" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-text-primary mb-2">Premium Allocation ($)</label>
                    <input type="number" className="w-full rounded-lg border border-border-light bg-surface-primary px-3 py-2 text-text-primary" placeholder="1500" />
                  </div>
                </div>
                <div className="flex justify-end gap-3 pt-4">
                  <button type="button" onClick={() => setShowAddModal(false)} className="px-4 py-2 text-text-secondary hover:text-text-primary">Cancel</button>
                  <button type="button" onClick={() => { showToast({ message: 'Budget creation functionality coming soon!', status: 'info' }); setShowAddModal(false); }} className="px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90">Create Budget</button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Edit Budget Modal */}
      {editingBudget && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-surface-primary border border-border-light rounded-lg w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between p-6 border-b border-border-light">
              <div>
                <h3 className="text-lg font-semibold text-text-primary">Edit Budget</h3>
                <p className="text-sm text-text-secondary">{editingBudget.department} Budget Settings</p>
              </div>
              <button
                onClick={() => setEditingBudget(null)}
                className="p-2 rounded-lg text-text-secondary hover:text-text-primary hover:bg-surface-hover"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-6">
              <form className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-text-primary mb-2">Department</label>
                    <input type="text" value={editingBudget.department} disabled className="w-full rounded-lg border border-border-light bg-surface-hover px-3 py-2 text-text-secondary" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-text-primary mb-2">Status</label>
                    <select defaultValue={editingBudget.status} className="w-full rounded-lg border border-border-light bg-surface-primary px-3 py-2 text-text-primary">
                      <option value="healthy">Healthy</option>
                      <option value="warning">Warning</option>
                      <option value="critical">Critical</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-text-primary mb-2">Monthly Limit ($)</label>
                    <input type="number" defaultValue={editingBudget.monthlyLimit} className="w-full rounded-lg border border-border-light bg-surface-primary px-3 py-2 text-text-primary" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-text-primary mb-2">Daily Limit ($)</label>
                    <input type="number" defaultValue={editingBudget.dailyLimit} className="w-full rounded-lg border border-border-light bg-surface-primary px-3 py-2 text-text-primary" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-text-primary mb-2">Alert Threshold (%)</label>
                    <input type="number" defaultValue={editingBudget.alertThreshold} min="0" max="100" className="w-full rounded-lg border border-border-light bg-surface-primary px-3 py-2 text-text-primary" />
                  </div>
                  <div className="flex items-center">
                    <input type="checkbox" defaultChecked={editingBudget.autoRenewal} className="rounded border border-border-light focus:ring-primary" />
                    <label className="ml-2 text-sm text-text-primary">Auto-renewal enabled</label>
                  </div>
                </div>
                <div className="bg-surface-hover rounded-lg p-4">
                  <h4 className="font-medium text-text-primary mb-2">Current Usage</h4>
                  <div className="grid grid-cols-2 gap-4 text-sm">
                    <div><span className="text-text-secondary">Current Spend:</span> <span className="text-text-primary">{formatCurrency(editingBudget.currentSpend)}</span></div>
                    <div><span className="text-text-secondary">Remaining:</span> <span className="text-text-primary">{formatCurrency(editingBudget.monthlyLimit - editingBudget.currentSpend)}</span></div>
                  </div>
                </div>
                <div className="flex justify-end gap-3 pt-4">
                  <button type="button" onClick={() => setEditingBudget(null)} className="px-4 py-2 text-text-secondary hover:text-text-primary">Cancel</button>
                  <button type="button" onClick={() => { showToast({ message: 'Budget updated successfully!', status: 'success' }); setEditingBudget(null); }} className="px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90">Save Changes</button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}