import { useState, useEffect } from 'react';
import { 
  Plus, 
  Edit, 
  Trash2, 
  Save, 
  X, 
  Search, 
  Filter, 
  Download,
  Upload,
  Pause,
  Play,
  Building2,
  Calendar,
  DollarSign
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '~/components/ui/card';
import { Button } from '~/components/ui/button';
import { Badge } from '~/components/ui/badge';
import { Input } from '~/components/ui/input';
import { Label } from '~/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '~/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '~/components/ui/dialog';
import { Alert, AlertDescription } from '~/components/ui/alert';

interface BudgetManagementTabProps {
  budgetData: any;
  onRefresh: () => void;
  showToast: (toast: any) => void;
}

interface BudgetFormData {
  businessUnit: string;
  budgetPeriod: string;
  period: {
    start: string;
    end: string;
    month: number;
    year: number;
  };
  allocations: {
    total: number;
    premium: number;
    costOptimized: number;
    emergency: number;
  };
  limits: {
    userCount: number;
    requestsPerUser: number;
    tokensPerUser: number;
  };
  alerts: {
    enabled: boolean;
    thresholds: {
      warning: number;
      critical: number;
      emergency: number;
    };
  };
  status: string;
  autoRenew: boolean;
}

const initialFormData: BudgetFormData = {
  businessUnit: '',
  budgetPeriod: 'monthly',
  period: {
    start: '',
    end: '',
    month: new Date().getMonth() + 1,
    year: new Date().getFullYear()
  },
  allocations: {
    total: 0,
    premium: 0,
    costOptimized: 0,
    emergency: 0
  },
  limits: {
    userCount: 0,
    requestsPerUser: 100,
    tokensPerUser: 50000
  },
  alerts: {
    enabled: true,
    thresholds: {
      warning: 75,
      critical: 90,
      emergency: 95
    }
  },
  status: 'active',
  autoRenew: true
};

const businessUnits = [
  'Operations', 'Engineering', 'Marketing', 'Sales', 'HR', 'Finance',
  'IT', 'Legal', 'Research & Development', 'Customer Support', 
  'Product Management', 'Design'
];

export default function BudgetManagementTab({ budgetData, onRefresh, showToast }: BudgetManagementTabProps) {
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [editingBudget, setEditingBudget] = useState<any>(null);
  const [formData, setFormData] = useState<BudgetFormData>(initialFormData);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterUnit, setFilterUnit] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Filter budgets based on search and filters
  const filteredBudgets = budgetData?.budgets?.filter((budget: any) => {
    const matchesSearch = budget.businessUnit.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesUnit = filterUnit === 'all' || budget.businessUnit === filterUnit;
    const matchesStatus = filterStatus === 'all' || budget.status === filterStatus;
    return matchesSearch && matchesUnit && matchesStatus;
  }) || [];

  // Calculate allocations when total changes
  useEffect(() => {
    if (formData.allocations.total > 0) {
      const total = formData.allocations.total;
      setFormData(prev => ({
        ...prev,
        allocations: {
          ...prev.allocations,
          premium: Math.floor(total * 0.3),
          costOptimized: Math.floor(total * 0.7),
          emergency: Math.floor(total * 0.1)
        },
        limits: {
          ...prev.limits,
          userCount: Math.floor(total / 100) // 1 user per $100
        }
      }));
    }
  }, [formData.allocations.total]);

  const handleCreateBudget = async () => {
    setIsSubmitting(true);
    try {
      // Calculate period dates
      const startDate = new Date(formData.period.year, formData.period.month - 1, 1);
      const endDate = new Date(formData.period.year, formData.period.month, 0);

      const budgetPayload = {
        ...formData,
        period: {
          ...formData.period,
          start: startDate.toISOString(),
          end: endDate.toISOString()
        }
      };

      const response = await fetch('/api/company/budget', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('token')}`
        },
        body: JSON.stringify(budgetPayload)
      });

      if (!response.ok) {
        throw new Error(`Failed to create budget: ${response.status}`);
      }

      showToast({
        message: 'Budget created successfully',
        status: 'success'
      });

      setIsCreateDialogOpen(false);
      setFormData(initialFormData);
      onRefresh();

    } catch (error: any) {
      showToast({
        message: `Error creating budget: ${error.message}`,
        status: 'error'
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUpdateBudget = async () => {
    if (!editingBudget) return;

    setIsSubmitting(true);
    try {
      const response = await fetch(`/api/company/budget/${editingBudget._id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('token')}`
        },
        body: JSON.stringify(formData)
      });

      if (!response.ok) {
        throw new Error(`Failed to update budget: ${response.status}`);
      }

      showToast({
        message: 'Budget updated successfully',
        status: 'success'
      });

      setIsEditDialogOpen(false);
      setEditingBudget(null);
      setFormData(initialFormData);
      onRefresh();

    } catch (error: any) {
      showToast({
        message: `Error updating budget: ${error.message}`,
        status: 'error'
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteBudget = async (budgetId: string, businessUnit: string) => {
    if (!confirm(`Are you sure you want to delete the budget for ${businessUnit}?`)) {
      return;
    }

    try {
      const response = await fetch(`/api/company/budget/${budgetId}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`
        }
      });

      if (!response.ok) {
        throw new Error(`Failed to delete budget: ${response.status}`);
      }

      showToast({
        message: 'Budget deleted successfully',
        status: 'success'
      });

      onRefresh();

    } catch (error: any) {
      showToast({
        message: `Error deleting budget: ${error.message}`,
        status: 'error'
      });
    }
  };

  const handleFreezeBudget = async (budgetId: string, businessUnit: string) => {
    try {
      const response = await fetch(`/api/company/budget/${budgetId}/freeze`, {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`
        }
      });

      if (!response.ok) {
        throw new Error(`Failed to freeze budget: ${response.status}`);
      }

      showToast({
        message: `Budget for ${businessUnit} frozen successfully`,
        status: 'success'
      });

      onRefresh();

    } catch (error: any) {
      showToast({
        message: `Error freezing budget: ${error.message}`,
        status: 'error'
      });
    }
  };

  const handleUnfreezeBudget = async (budgetId: string, businessUnit: string) => {
    try {
      const response = await fetch(`/api/company/budget/${budgetId}/unfreeze`, {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`
        }
      });

      if (!response.ok) {
        throw new Error(`Failed to unfreeze budget: ${response.status}`);
      }

      showToast({
        message: `Budget for ${businessUnit} unfrozen successfully`,
        status: 'success'
      });

      onRefresh();

    } catch (error: any) {
      showToast({
        message: `Error unfreezing budget: ${error.message}`,
        status: 'error'
      });
    }
  };

  const openEditDialog = (budget: any) => {
    setEditingBudget(budget);
    setFormData({
      businessUnit: budget.businessUnit,
      budgetPeriod: budget.budgetPeriod,
      period: {
        start: budget.period.start,
        end: budget.period.end,
        month: budget.period.month,
        year: budget.period.year
      },
      allocations: budget.allocations,
      limits: budget.limits,
      alerts: budget.alerts,
      status: budget.status,
      autoRenew: budget.autoRenew
    });
    setIsEditDialogOpen(true);
  };

  const BudgetForm = ({ isEdit = false }) => (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <Label htmlFor="businessUnit">Business Unit</Label>
          <Select value={formData.businessUnit} onValueChange={(value) => setFormData(prev => ({ ...prev, businessUnit: value }))}>
            <SelectTrigger>
              <SelectValue placeholder="Select business unit" />
            </SelectTrigger>
            <SelectContent>
              {businessUnits.map(unit => (
                <SelectItem key={unit} value={unit}>{unit}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div>
          <Label htmlFor="budgetPeriod">Budget Period</Label>
          <Select value={formData.budgetPeriod} onValueChange={(value) => setFormData(prev => ({ ...prev, budgetPeriod: value }))}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="monthly">Monthly</SelectItem>
              <SelectItem value="semester">Semester</SelectItem>
              <SelectItem value="yearly">Yearly</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <Label htmlFor="month">Month</Label>
          <Select value={formData.period.month.toString()} onValueChange={(value) => setFormData(prev => ({ ...prev, period: { ...prev.period, month: parseInt(value) } }))}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Array.from({ length: 12 }, (_, i) => (
                <SelectItem key={i + 1} value={(i + 1).toString()}>
                  {new Date(0, i).toLocaleString('default', { month: 'long' })}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div>
          <Label htmlFor="year">Year</Label>
          <Input
            type="number"
            value={formData.period.year}
            onChange={(e) => setFormData(prev => ({ ...prev, period: { ...prev.period, year: parseInt(e.target.value) } }))}
            min="2024"
            max="2030"
          />
        </div>
      </div>

      <div>
        <Label htmlFor="totalBudget">Total Budget ($)</Label>
        <Input
          type="number"
          value={formData.allocations.total}
          onChange={(e) => setFormData(prev => ({ ...prev, allocations: { ...prev.allocations, total: parseFloat(e.target.value) || 0 } }))}
          min="0"
          step="100"
        />
        <p className="text-sm text-gray-500 mt-1">
          Premium: ${formData.allocations.premium.toLocaleString()} | 
          Cost-Optimized: ${formData.allocations.costOptimized.toLocaleString()} | 
          Emergency: ${formData.allocations.emergency.toLocaleString()}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div>
          <Label htmlFor="userCount">Max Users</Label>
          <Input
            type="number"
            value={formData.limits.userCount}
            onChange={(e) => setFormData(prev => ({ ...prev, limits: { ...prev.limits, userCount: parseInt(e.target.value) || 0 } }))}
            min="0"
          />
        </div>

        <div>
          <Label htmlFor="requestsPerUser">Requests/User/Day</Label>
          <Input
            type="number"
            value={formData.limits.requestsPerUser}
            onChange={(e) => setFormData(prev => ({ ...prev, limits: { ...prev.limits, requestsPerUser: parseInt(e.target.value) || 0 } }))}
            min="0"
          />
        </div>

        <div>
          <Label htmlFor="tokensPerUser">Tokens/User/Day</Label>
          <Input
            type="number"
            value={formData.limits.tokensPerUser}
            onChange={(e) => setFormData(prev => ({ ...prev, limits: { ...prev.limits, tokensPerUser: parseInt(e.target.value) || 0 } }))}
            min="0"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div>
          <Label htmlFor="warningThreshold">Warning Threshold (%)</Label>
          <Input
            type="number"
            value={formData.alerts.thresholds.warning}
            onChange={(e) => setFormData(prev => ({ ...prev, alerts: { ...prev.alerts, thresholds: { ...prev.alerts.thresholds, warning: parseInt(e.target.value) || 0 } } }))}
            min="0"
            max="100"
          />
        </div>

        <div>
          <Label htmlFor="criticalThreshold">Critical Threshold (%)</Label>
          <Input
            type="number"
            value={formData.alerts.thresholds.critical}
            onChange={(e) => setFormData(prev => ({ ...prev, alerts: { ...prev.alerts, thresholds: { ...prev.alerts.thresholds, critical: parseInt(e.target.value) || 0 } } }))}
            min="0"
            max="100"
          />
        </div>

        <div>
          <Label htmlFor="emergencyThreshold">Emergency Threshold (%)</Label>
          <Input
            type="number"
            value={formData.alerts.thresholds.emergency}
            onChange={(e) => setFormData(prev => ({ ...prev, alerts: { ...prev.alerts, thresholds: { ...prev.alerts.thresholds, emergency: parseInt(e.target.value) || 0 } } }))}
            min="0"
            max="100"
          />
        </div>
      </div>

      <div className="flex items-center justify-between pt-4">
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            setIsCreateDialogOpen(false);
            setIsEditDialogOpen(false);
            setFormData(initialFormData);
          }}
        >
          Cancel
        </Button>
        <Button
          onClick={isEdit ? handleUpdateBudget : handleCreateBudget}
          disabled={isSubmitting || !formData.businessUnit || !formData.allocations.total}
        >
          {isSubmitting ? 'Saving...' : (isEdit ? 'Update Budget' : 'Create Budget')}
        </Button>
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      {/* Header with Actions */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Budget Management</h2>
          <p className="text-gray-600">Create, edit, and manage company budgets</p>
        </div>
        <div className="flex items-center space-x-3">
          <Dialog open={isCreateDialogOpen} onOpenChange={setIsCreateDialogOpen}>
            <DialogTrigger asChild>
              <Button>
                <Plus className="h-4 w-4 mr-2" />
                Create Budget
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-4xl">
              <DialogHeader>
                <DialogTitle>Create New Budget</DialogTitle>
                <DialogDescription>
                  Set up a new budget for a business unit
                </DialogDescription>
              </DialogHeader>
              <BudgetForm />
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* Filters and Search */}
      <Card>
        <CardContent className="p-4">
          <div className="flex items-center space-x-4">
            <div className="flex-1">
              <div className="relative">
                <Search className="h-4 w-4 absolute left-3 top-3 text-gray-400" />
                <Input
                  placeholder="Search budgets..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-10"
                />
              </div>
            </div>
            
            <Select value={filterUnit} onValueChange={setFilterUnit}>
              <SelectTrigger className="w-48">
                <SelectValue placeholder="Filter by unit" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Units</SelectItem>
                {businessUnits.map(unit => (
                  <SelectItem key={unit} value={unit}>{unit}</SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={filterStatus} onValueChange={setFilterStatus}>
              <SelectTrigger className="w-40">
                <SelectValue placeholder="Filter by status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="frozen">Frozen</SelectItem>
                <SelectItem value="exceeded">Exceeded</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Budgets Table */}
      <Card>
        <CardHeader>
          <CardTitle>Budget List ({filteredBudgets.length})</CardTitle>
          <CardDescription>
            Manage all company budgets with full CRUD operations
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b">
                  <th className="text-left py-3">Business Unit</th>
                  <th className="text-left py-3">Period</th>
                  <th className="text-right py-3">Total Budget</th>
                  <th className="text-right py-3">Spent</th>
                  <th className="text-right py-3">Remaining</th>
                  <th className="text-center py-3">Status</th>
                  <th className="text-center py-3">Usage</th>
                  <th className="text-center py-3">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredBudgets.map((budget: any) => {
                  const usagePercentage = budget.allocations?.total > 0 
                    ? (budget.spent?.total / budget.allocations?.total) * 100 
                    : 0;
                  
                  return (
                    <tr key={budget._id} className="border-b hover:bg-gray-50">
                      <td className="py-4">
                        <div className="flex items-center space-x-2">
                          <Building2 className="h-4 w-4 text-gray-400" />
                          <span className="font-medium">{budget.businessUnit}</span>
                        </div>
                      </td>
                      <td className="py-4">
                        <div className="flex items-center space-x-2">
                          <Calendar className="h-4 w-4 text-gray-400" />
                          <span>{budget.period?.month}/{budget.period?.year}</span>
                        </div>
                      </td>
                      <td className="py-4 text-right font-medium">
                        ${(budget.allocations?.total || 0).toLocaleString()}
                      </td>
                      <td className="py-4 text-right">
                        ${(budget.spent?.total || 0).toLocaleString()}
                      </td>
                      <td className="py-4 text-right">
                        ${(budget.remaining?.total || 0).toLocaleString()}
                      </td>
                      <td className="py-4 text-center">
                        <Badge 
                          variant={
                            budget.status === 'active' ? 'default' :
                            budget.status === 'frozen' ? 'secondary' :
                            'destructive'
                          }
                        >
                          {budget.status}
                        </Badge>
                      </td>
                      <td className="py-4 text-center">
                        <div className="flex items-center justify-center space-x-2">
                          <span className="text-sm">{usagePercentage.toFixed(0)}%</span>
                          <div className="w-12 bg-gray-200 rounded-full h-2">
                            <div 
                              className={`h-2 rounded-full ${
                                usagePercentage > 90 ? 'bg-red-500' :
                                usagePercentage > 75 ? 'bg-yellow-500' :
                                'bg-green-500'
                              }`}
                              style={{ width: `${Math.min(usagePercentage, 100)}%` }}
                            />
                          </div>
                        </div>
                      </td>
                      <td className="py-4">
                        <div className="flex items-center justify-center space-x-1">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => openEditDialog(budget)}
                          >
                            <Edit className="h-3 w-3" />
                          </Button>
                          
                          {budget.status === 'active' ? (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleFreezeBudget(budget._id, budget.businessUnit)}
                            >
                              <Pause className="h-3 w-3" />
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleUnfreezeBudget(budget._id, budget.businessUnit)}
                            >
                              <Play className="h-3 w-3" />
                            </Button>
                          )}
                          
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleDeleteBudget(budget._id, budget.businessUnit)}
                            className="text-red-600 hover:text-red-700"
                          >
                            <Trash2 className="h-3 w-3" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {filteredBudgets.length === 0 && (
            <div className="text-center py-8">
              <p className="text-gray-500">No budgets found matching your criteria.</p>
              <Button 
                variant="outline" 
                className="mt-4"
                onClick={() => setIsCreateDialogOpen(true)}
              >
                <Plus className="h-4 w-4 mr-2" />
                Create First Budget
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Edit Dialog */}
      <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle>Edit Budget</DialogTitle>
            <DialogDescription>
              Update budget settings for {editingBudget?.businessUnit}
            </DialogDescription>
          </DialogHeader>
          <BudgetForm isEdit={true} />
        </DialogContent>
      </Dialog>
    </div>
  );
}