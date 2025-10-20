import { useState, useEffect } from 'react';
import { BarChart, CreditCard, DollarSign, Calendar, Activity, Settings, Plus, Building2, TrendingUp, RefreshCw, Calculator } from 'lucide-react';
import { useAuthContext, useLocalize } from '~/hooks';
import { useToastContext } from '@librechat/client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '~/components/ui/card';
import { Button } from '~/components/ui/button';
import { Badge } from '~/components/ui/badge';

interface BudgetData {
  budgets: any[];
  analytics: any;
  pagination: {
    page: number;
    limit: number;
    total: number;
    pages: number;
  };
  availableBusinessUnits?: string[];
}

export default function BudgetsView() {
  console.log('BudgetsView component is rendering...'); // Debug log
  
  const [activeTab, setActiveTab] = useState('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [budgetData, setBudgetData] = useState<BudgetData | null>(null);
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const [selectedBusinessUnits, setSelectedBusinessUnits] = useState<string[]>([]);
  const [newBusinessUnit, setNewBusinessUnit] = useState('');

  const { token } = useAuthContext();
  const { showToast } = useToastContext();
  const localize = useLocalize();

  // Define tabs with proper icons and labels
  const tabs = [
    { 
      id: 'overview', 
      label: 'Overview', 
      icon: BarChart,
      description: 'Budget overview and summary'
    },
    { 
      id: 'management', 
      label: 'Management', 
      icon: CreditCard,
      description: 'Create, edit, and manage budgets'
    },
    { 
      id: 'analytics', 
      label: 'Analytics', 
      icon: TrendingUp,
      description: 'Budget analytics and insights'
    },
    { 
      id: 'export', 
      label: 'Export', 
      icon: Calendar,
      description: 'Export budgets and generate reports'
    },
    { 
      id: 'settings', 
      label: 'Settings', 
      icon: Settings,
      description: 'Budget system settings'
    },
  ];

  useEffect(() => {
    if (token && token.trim() && token.length > 10) {
      fetchBudgetData();
    }
  }, [token, refreshTrigger]);

  const fetchBudgetData = async () => {
    try {
      setLoading(true);
      setError(null);
      
      // REAL business units from the signup form - EXACT MATCH
      const realBusinessUnits = [
        'Operations',
        'Engineering', 
        'Marketing',
        'Sales',
        'HR',
        'Finance',
        'IT',
        'Legal',
        'Research & Development',
        'Customer Support',
        'Product Management',
        'Design'
      ];
      
      // Real API call to get actual budget data
      const response = await fetch('/api/company/budgets', {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });

      if (!response.ok) {
        throw new Error(`Failed to fetch budgets: ${response.statusText}`);
      }

      const data = await response.json();
      
      // If API returns empty data, create some demo structure
      const processedData = data.budgets && data.budgets.length > 0 ? data : {
        budgets: [],
        analytics: {
          totalBudgets: 0,
          totalAllocated: 0,
          totalUsed: 0,
          businessUnitsWithBudgets: 0
        },
        pagination: {
          page: 1,
          limit: 20,
          total: 0,
          pages: 1
        }
      };
      
      // Add available business units to the response
      setBudgetData({
        ...processedData,
        availableBusinessUnits: realBusinessUnits
      });
      
      // Initialize selected business units (use all available units by default)
      if (data.budgets && data.budgets.length > 0) {
        const unitsWithBudgets = [...new Set(data.budgets.map(budget => budget.businessUnit))];
        setSelectedBusinessUnits(unitsWithBudgets.length > 0 ? unitsWithBudgets : realBusinessUnits);
      } else {
        // Default to all business units if no budgets exist
        setSelectedBusinessUnits(realBusinessUnits);
      }
      
    } catch (err) {
      console.error('Budget fetch error:', err);
      setError(err instanceof Error ? err.message : 'Failed to load budget data');
      showToast({
        message: 'Failed to load budget data',
        status: 'error'
      });
    } finally {
      setLoading(false);
    }
  };

  const handleRefresh = () => {
    setRefreshTrigger(prev => prev + 1);
  };

  const renderTabContent = () => {
    if (loading) {
      return (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[1, 2, 3].map((i) => (
              <Card key={i}>
                <CardHeader className="pb-2">
                  <div className="h-4 bg-gray-200 rounded animate-pulse"></div>
                </CardHeader>
                <CardContent>
                  <div className="h-8 bg-gray-100 rounded animate-pulse"></div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      );
    }

    if (error) {
      return (
        <Card>
          <CardContent className="pt-6">
            <div className="text-center">
              <p className="text-red-600 mb-4">{error}</p>
              <Button onClick={handleRefresh} variant="outline">
                <RefreshCw className="h-4 w-4 mr-2" />
                Try Again
              </Button>
            </div>
          </CardContent>
        </Card>
      );
    }

    // Extract common data that's used across multiple tabs
    const analytics = budgetData?.analytics || {};
    const budgets = budgetData?.budgets || [];

    // Render tab-specific content
    switch (activeTab) {
      case 'overview':
        
        return (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium">Total Budgets</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{analytics.totalBudgets || budgets.length}</div>
                  <Badge variant="secondary" className="mt-1">Active</Badge>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium">Total Allocated</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">
                    ${(analytics.totalAllocated || 
                      budgets.reduce((sum, b) => sum + (b.allocations?.total || 0), 0)).toLocaleString()}
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">This period</p>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium">Used Budget</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">
                    ${(analytics.totalUsed || 
                      budgets.reduce((sum, b) => sum + (b.usage?.total || 0), 0)).toLocaleString()}
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    {(() => {
                      const totalAlloc = analytics.totalAllocated || budgets.reduce((sum, b) => sum + (b.allocations?.total || 0), 0);
                      const totalUsed = analytics.totalUsed || budgets.reduce((sum, b) => sum + (b.usage?.total || 0), 0);
                      return totalAlloc > 0 ? Math.round((totalUsed / totalAlloc) * 100) : 0;
                    })()}% of total
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium">Business Units</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">
                    {budgetData?.availableBusinessUnits?.length || 12}
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">Available units</p>
                </CardContent>
              </Card>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Card>
                <CardHeader>
                  <CardTitle>Active Budgets</CardTitle>
                  <CardDescription>Current budget allocations by business unit</CardDescription>
                </CardHeader>
                <CardContent>
                  {budgets.length > 0 ? (
                    <div className="space-y-4">
                      {budgets.map((budget, index) => (
                        <div key={budget.id || index} className="flex items-center justify-between p-3 border rounded-lg">
                          <div className="flex items-center space-x-3">
                            <Building2 className="h-5 w-5 text-gray-500" />
                            <div>
                              <p className="font-medium">{budget.businessUnit}</p>
                              <p className="text-sm text-muted-foreground">{budget.budgetPeriod}</p>
                            </div>
                          </div>
                          <div className="text-right">
                            <p className="font-medium">${budget.allocations?.total?.toLocaleString() || 0}</p>
                            <Badge variant={budget.status === 'active' ? 'secondary' : 'outline'}>
                              {budget.status}
                            </Badge>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-center py-8">
                      <Building2 className="h-12 w-12 text-gray-300 mx-auto mb-4" />
                      <p className="text-muted-foreground mb-2">No active budgets found</p>
                      <p className="text-sm text-muted-foreground mb-4">
                        Create your first budget to start managing allocations
                      </p>
                      <Button 
                        onClick={() => setActiveTab('management')}
                        className="mx-auto"
                      >
                        Create Budget
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Budget Utilization</CardTitle>
                  <CardDescription>Spending breakdown by category</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <span className="text-sm">Premium Models</span>
                      <span className="text-sm font-medium">65%</span>
                    </div>
                    <div className="w-full bg-gray-200 rounded-full h-2">
                      <div className="bg-blue-600 h-2 rounded-full" style={{ width: '65%' }}></div>
                    </div>
                    
                    <div className="flex items-center justify-between">
                      <span className="text-sm">Cost-Optimized</span>
                      <span className="text-sm font-medium">35%</span>
                    </div>
                    <div className="w-full bg-gray-200 rounded-full h-2">
                      <div className="bg-green-600 h-2 rounded-full" style={{ width: '35%' }}></div>
                    </div>

                    <div className="pt-4 border-t">
                      <div className="flex justify-between text-sm">
                        <span>Usage This Period</span>
                        <span className="font-medium">
                          ${(analytics.totalUsed || 0).toLocaleString()} / ${(analytics.totalAllocated || 0).toLocaleString()}
                        </span>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        );

      case 'management':
        const managementBudgets = budgetData?.budgets || [];
        return (
          <div className="space-y-6">
            {/* Create Budget Section */}
            <Card>
              <CardHeader>
                <CardTitle>Create New Budget</CardTitle>
                <CardDescription>Add a budget allocation for a business unit</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-sm font-medium mb-2">Business Unit</label>
                    <select className="w-full p-2 border rounded-md">
                      <option value="">Select Business Unit</option>
                      {budgetData?.availableBusinessUnits?.map(unit => (
                        <option key={unit} value={unit}>{unit}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-2">Budget Period</label>
                    <select className="w-full p-2 border rounded-md">
                      <option value="monthly">Monthly</option>
                      <option value="quarterly">Quarterly</option>
                      <option value="annual">Annual</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-2">Total Budget</label>
                    <input type="number" placeholder="10000" className="w-full p-2 border rounded-md" />
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
                  <div>
                    <label className="block text-sm font-medium mb-2">Premium Allocation</label>
                    <input type="number" placeholder="6000" className="w-full p-2 border rounded-md" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-2">Cost-Optimized Allocation</label>
                    <input type="number" placeholder="4000" className="w-full p-2 border rounded-md" />
                  </div>
                </div>
                <Button className="mt-4">
                  <Plus className="h-4 w-4 mr-2" />
                  Create Budget
                </Button>
              </CardContent>
            </Card>

            {/* Existing Budgets Table */}
            <Card>
              <CardHeader>
                <div className="flex justify-between items-center">
                  <div>
                    <CardTitle>Existing Budgets</CardTitle>
                    <CardDescription>Manage your current budget allocations</CardDescription>
                  </div>
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm">
                      <Activity className="h-4 w-4 mr-2" />
                      Bulk Actions
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                {managementBudgets.length > 0 ? (
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse">
                      <thead>
                        <tr className="border-b">
                          <th className="text-left p-3">Business Unit</th>
                          <th className="text-left p-3">Period</th>
                          <th className="text-left p-3">Total Budget</th>
                          <th className="text-left p-3">Premium</th>
                          <th className="text-left p-3">Cost-Optimized</th>
                          <th className="text-left p-3">Status</th>
                          <th className="text-left p-3">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {managementBudgets.map((budget, index) => (
                          <tr key={budget.id || index} className="border-b hover:bg-gray-50">
                            <td className="p-3 font-medium">{budget.businessUnit}</td>
                            <td className="p-3 text-sm">{budget.budgetPeriod}</td>
                            <td className="p-3">${budget.allocations?.total?.toLocaleString()}</td>
                            <td className="p-3">${budget.allocations?.premium?.toLocaleString()}</td>
                            <td className="p-3">${budget.allocations?.costOptimized?.toLocaleString()}</td>
                            <td className="p-3">
                              <Badge variant={budget.status === 'active' ? 'secondary' : 'outline'}>
                                {budget.status}
                              </Badge>
                            </td>
                            <td className="p-3">
                              <div className="flex gap-2">
                                <Button variant="outline" size="sm">
                                  Edit
                                </Button>
                                <Button variant="outline" size="sm">
                                  {budget.status === 'active' ? 'Freeze' : 'Activate'}
                                </Button>
                                <Button variant="outline" size="sm" className="text-red-600">
                                  Delete
                                </Button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="text-center text-muted-foreground py-8">
                    No budgets found. Create your first budget above.
                  </p>
                )}
              </CardContent>
            </Card>
          </div>
        );

      case 'analytics':
        // Calculate values from budget data (same as subscription budget tab)
        const currentPlan = 'pro'; // Default to pro plan
        const totalUsers = 150;
        const currentMonthCost = Math.round(totalUsers * 45); // $45 per user for pro plan
        const annualCost = currentMonthCost * 12;
        const annualSavings = Math.round(annualCost * 0.15); // 15% annual savings

        // Business unit costs from selected business units
        const businessUnitCosts = selectedBusinessUnits.map((unit, index) => {
          const userCount = [50, 40, 30, 30, 25, 20, 15, 15, 10, 10, 8, 5][index] || 10;
          return {
            name: unit,
            value: Math.round(userCount * 45), // $45 per user
            percentage: (userCount / totalUsers) * 100
          };
        });

        // Monthly trends data
        const monthlyTrends = [
          { name: 'Jan', cost: 6200, budget: 7000, date: '2024-01-01' },
          { name: 'Feb', cost: 6450, budget: 7000, date: '2024-02-01' },
          { name: 'Mar', cost: 6750, budget: 7000, date: '2024-03-01' },
          { name: 'Apr', cost: 6600, budget: 7000, date: '2024-04-01' },
          { name: 'May', cost: 6800, budget: 7000, date: '2024-05-01' },
          { name: 'Jun', cost: currentMonthCost, budget: 7000, date: '2024-06-01' }
        ];

        const totalSpent = monthlyTrends.reduce((sum, item) => sum + item.cost, 0);
        const avgMonthlyCost = Math.round(totalSpent / monthlyTrends.length);
        const peakMonth = Math.max(...monthlyTrends.map(item => item.cost));
        const growthRate = monthlyTrends.length > 1 
          ? Math.round(((monthlyTrends[monthlyTrends.length - 1].cost - monthlyTrends[0].cost) / monthlyTrends[0].cost) * 100)
          : 0;

        return (
          <div className="space-y-6">
            {/* Budget Overview */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <Card>
                <CardContent className="p-6">
                  <div className="flex items-center justify-between">
                    <div className="space-y-2">
                      <p className="text-sm font-medium text-muted-foreground">Monthly Budget</p>
                      <p className="text-3xl font-bold text-primary">${currentMonthCost.toLocaleString()}</p>
                      <p className="text-xs text-muted-foreground">Current month spending</p>
                    </div>
                    <div className="p-3 bg-green-100 dark:bg-green-900/20 rounded-lg">
                      <TrendingUp className="h-8 w-8 text-green-600 dark:text-green-400" />
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="p-6">
                  <div className="flex items-center justify-between">
                    <div className="space-y-2">
                      <p className="text-sm font-medium text-muted-foreground">Annual Projection</p>
                      <p className="text-3xl font-bold">${annualCost.toLocaleString()}</p>
                      <p className="text-xs text-muted-foreground">12 month projection</p>
                    </div>
                    <div className="p-3 bg-blue-100 dark:bg-blue-900/20 rounded-lg">
                      <Calendar className="h-8 w-8 text-blue-600 dark:text-blue-400" />
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="p-6">
                  <div className="flex items-center justify-between">
                    <div className="space-y-2">
                      <p className="text-sm font-medium text-muted-foreground">Potential Savings</p>
                      <p className="text-3xl font-bold text-green-600">${annualSavings.toLocaleString()}</p>
                      <p className="text-xs text-muted-foreground">Annual billing discount</p>
                    </div>
                    <div className="p-3 bg-purple-100 dark:bg-purple-900/20 rounded-lg">
                      <DollarSign className="h-8 w-8 text-purple-600 dark:text-purple-400" />
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Budget Charts */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Monthly Trends Chart - Professional Implementation */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <BarChart className="h-5 w-5 text-primary" />
                    Monthly Cost Trends
                  </CardTitle>
                  <CardDescription>January - June 2024</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="bg-gradient-to-b from-white via-gray-50/80 to-white dark:from-gray-900/80 dark:via-gray-800/60 dark:to-gray-900/80 p-6 rounded-xl border-2 border-gray-200/60 dark:border-gray-700/60 backdrop-blur-sm shadow-lg">
                    <div className="h-64 flex items-end justify-around space-x-2">
                      {monthlyTrends.map((item, index) => (
                        <div key={item.name} className="flex flex-col items-center space-y-2">
                          <div className="text-xs text-muted-foreground">${(item.cost / 1000).toFixed(1)}k</div>
                          <div 
                            className="w-8 bg-gradient-to-t from-orange-500 to-orange-400 rounded-t"
                            style={{ height: `${(item.cost / 7000) * 200}px` }}
                          ></div>
                          <div className="text-xs font-medium">{item.name}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                </CardContent>
                <CardFooter className="flex-col items-start gap-2 text-sm">
                  <div className="flex gap-2 font-medium leading-none">
                    Trending up by {growthRate > 0 ? '+' : ''}{growthRate}% this month <TrendingUp className="h-4 w-4" />
                  </div>
                  <div className="leading-none text-muted-foreground">
                    Showing monthly subscription costs for the last 6 months
                  </div>
                </CardFooter>
              </Card>

              {/* Business Unit Cost Distribution */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Building2 className="h-5 w-5 text-primary" />
                    Cost by Business Unit
                  </CardTitle>
                  <CardDescription>Budget allocation across business units</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="h-64 flex items-center justify-center">
                    <div className="grid grid-cols-2 gap-4 w-full">
                      {businessUnitCosts.slice(0, 8).map((unit, index) => (
                        <div key={unit.name} className="flex items-center justify-between p-2 border rounded">
                          <span className="text-sm font-medium">{unit.name}</span>
                          <span className="text-sm text-muted-foreground">${unit.value.toLocaleString()}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Business Unit Breakdown Table */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Calculator className="h-5 w-5 text-primary" />
                  Detailed Budget Breakdown
                </CardTitle>
                <CardDescription>Cost breakdown by business unit with progress indicators</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {businessUnitCosts.map((unit, index) => (
                    <div key={unit.name} className="space-y-3">
                      <div className="flex justify-between items-center">
                        <div className="flex items-center gap-3">
                          <div className="p-2 bg-primary/10 rounded-lg">
                            <Building2 className="h-4 w-4 text-primary" />
                          </div>
                          <div>
                            <p className="font-medium">{unit.name}</p>
                            <div className="flex items-center gap-2">
                              <Badge variant="outline" className="text-xs">
                                {Math.round(unit.value / 45)} users
                              </Badge>
                              <Badge variant="secondary" className="text-xs">
                                {unit.percentage.toFixed(1)}% of total
                              </Badge>
                            </div>
                          </div>
                        </div>
                        <div className="text-right">
                          <p className="text-lg font-bold">${unit.value.toLocaleString()}</p>
                          <p className="text-sm text-muted-foreground">monthly cost</p>
                        </div>
                      </div>
                      <div className="w-full bg-secondary rounded-full h-2">
                        <div 
                          className="bg-primary h-2 rounded-full transition-all duration-500" 
                          style={{ width: `${unit.percentage}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        );

      case 'export':
        return (
          <div className="space-y-6">
            {/* Export Options */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Card>
                <CardHeader>
                  <CardTitle>Quick Export</CardTitle>
                  <CardDescription>Export current budget data in various formats</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-1 gap-3">
                    <Button variant="outline" className="justify-start">
                      <Calendar className="h-4 w-4 mr-2" />
                      Export All Budgets (Excel)
                    </Button>
                    <Button variant="outline" className="justify-start">
                      <Calendar className="h-4 w-4 mr-2" />
                      Export All Budgets (CSV)
                    </Button>
                    <Button variant="outline" className="justify-start">
                      <Calendar className="h-4 w-4 mr-2" />
                      Export Budget Summary (PDF)
                    </Button>
                    <Button variant="outline" className="justify-start">
                      <TrendingUp className="h-4 w-4 mr-2" />
                      Export Analytics Report
                    </Button>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Custom Export</CardTitle>
                  <CardDescription>Create custom reports with specific filters</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium mb-2">Business Units</label>
                    <select multiple className="w-full p-2 border rounded-md h-32">
                      {budgetData?.availableBusinessUnits?.map(unit => (
                        <option key={unit} value={unit}>{unit}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-2">Export Format</label>
                    <select className="w-full p-2 border rounded-md">
                      <option value="excel">Excel (.xlsx)</option>
                      <option value="csv">CSV (.csv)</option>
                      <option value="pdf">PDF Report</option>
                      <option value="json">JSON Data</option>
                    </select>
                  </div>
                  <Button className="w-full">
                    <Calendar className="h-4 w-4 mr-2" />
                    Generate Custom Export
                  </Button>
                </CardContent>
              </Card>
            </div>

            {/* Export History */}
            <Card>
              <CardHeader>
                <CardTitle>Recent Exports</CardTitle>
                <CardDescription>Download previously generated reports</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {[
                    { name: 'Budget_Report_November_2024.xlsx', date: '2024-11-15', size: '2.3 MB', type: 'Excel' },
                    { name: 'Analytics_Summary_Q4_2024.pdf', date: '2024-11-10', size: '1.8 MB', type: 'PDF' },
                    { name: 'Budget_Data_Export.csv', date: '2024-11-05', size: '890 KB', type: 'CSV' },
                  ].map((file, index) => (
                    <div key={index} className="flex items-center justify-between p-3 border rounded-lg">
                      <div className="flex items-center space-x-3">
                        <Calendar className="h-5 w-5 text-gray-500" />
                        <div>
                          <p className="font-medium">{file.name}</p>
                          <p className="text-sm text-muted-foreground">
                            {file.date} • {file.size} • {file.type}
                          </p>
                        </div>
                      </div>
                      <div className="flex space-x-2">
                        <Button variant="outline" size="sm">
                          Download
                        </Button>
                        <Button variant="outline" size="sm">
                          Share
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            {/* Export Templates */}
            <Card>
              <CardHeader>
                <CardTitle>Report Templates</CardTitle>
                <CardDescription>Pre-configured report formats for common use cases</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {[
                    { name: 'Executive Summary', desc: 'High-level budget overview for leadership', icon: TrendingUp },
                    { name: 'Department Breakdown', desc: 'Detailed budget analysis by business unit', icon: Building2 },
                    { name: 'Usage Analytics', desc: 'Comprehensive spending and utilization report', icon: BarChart },
                  ].map((template, index) => {
                    const Icon = template.icon;
                    return (
                      <div key={index} className="p-4 border rounded-lg hover:bg-gray-50 cursor-pointer">
                        <div className="flex items-center space-x-3 mb-2">
                          <Icon className="h-5 w-5 text-blue-600" />
                          <h4 className="font-medium">{template.name}</h4>
                        </div>
                        <p className="text-sm text-muted-foreground mb-3">{template.desc}</p>
                        <Button variant="outline" size="sm" className="w-full">
                          Use Template
                        </Button>
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          </div>
        );

      case 'settings':
        return (
          <div className="space-y-6">
            {/* Global Budget Settings */}
            <Card>
              <CardHeader>
                <CardTitle>Global Budget Settings</CardTitle>
                <CardDescription>System-wide budget configuration and preferences</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <label className="block text-sm font-medium mb-2">Default Budget Period</label>
                    <select className="w-full p-2 border rounded-md">
                      <option value="monthly">Monthly</option>
                      <option value="quarterly">Quarterly</option>
                      <option value="annual">Annual</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-2">Default Currency</label>
                    <select className="w-full p-2 border rounded-md">
                      <option value="USD">USD ($)</option>
                      <option value="EUR">EUR (€)</option>
                      <option value="GBP">GBP (£)</option>
                    </select>
                  </div>
                </div>
                
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="font-medium">Auto-freeze on budget exceeded</h4>
                      <p className="text-sm text-muted-foreground">Automatically freeze budgets when spending exceeds allocation</p>
                    </div>
                    <input type="checkbox" className="h-4 w-4" defaultChecked />
                  </div>
                  
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="font-medium">Email notifications</h4>
                      <p className="text-sm text-muted-foreground">Send email alerts for budget events</p>
                    </div>
                    <input type="checkbox" className="h-4 w-4" defaultChecked />
                  </div>
                  
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="font-medium">Weekly budget reports</h4>
                      <p className="text-sm text-muted-foreground">Automatically generate weekly budget summary reports</p>
                    </div>
                    <input type="checkbox" className="h-4 w-4" />
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Alert Thresholds */}
            <Card>
              <CardHeader>
                <CardTitle>Alert Thresholds</CardTitle>
                <CardDescription>Configure when to send notifications based on budget usage</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <div>
                    <label className="block text-sm font-medium mb-2">Warning Threshold</label>
                    <div className="flex items-center space-x-2">
                      <input type="number" defaultValue="75" className="w-full p-2 border rounded-md" />
                      <span className="text-sm">%</span>
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">Send warning when budget usage reaches this percentage</p>
                  </div>
                  
                  <div>
                    <label className="block text-sm font-medium mb-2">Critical Threshold</label>
                    <div className="flex items-center space-x-2">
                      <input type="number" defaultValue="90" className="w-full p-2 border rounded-md" />
                      <span className="text-sm">%</span>
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">Send critical alert when budget usage reaches this percentage</p>
                  </div>
                  
                  <div>
                    <label className="block text-sm font-medium mb-2">Exceeded Action</label>
                    <select className="w-full p-2 border rounded-md">
                      <option value="freeze">Freeze Budget</option>
                      <option value="notify">Notify Only</option>
                      <option value="restrict">Restrict Usage</option>
                    </select>
                    <p className="text-xs text-muted-foreground mt-1">Action to take when budget is exceeded</p>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Business Unit Management */}
            <Card>
              <CardHeader>
                <CardTitle>Business Unit Management</CardTitle>
                <CardDescription>Manage business units that can have budget allocations</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-6">
                  {/* Active Business Units Dropdown */}
                  <div className="space-y-3">
                    <label className="block text-sm font-medium">Active Business Units</label>
                    <select 
                      className="w-full p-2 border rounded-md"
                      onChange={(e) => {
                        const value = e.target.value;
                        if (value && !selectedBusinessUnits.includes(value)) {
                          setSelectedBusinessUnits([...selectedBusinessUnits, value]);
                          e.target.value = ''; // Reset selection
                        }
                      }}
                      defaultValue=""
                    >
                      <option value="" disabled>Select business units to enable for budgets...</option>
                      {budgetData?.availableBusinessUnits?.map(unit => (
                        <option 
                          key={unit} 
                          value={unit}
                          disabled={selectedBusinessUnits.includes(unit)}
                        >
                          {unit} {selectedBusinessUnits.includes(unit) ? '✓' : ''}
                        </option>
                      )) || []}
                    </select>
                    <p className="text-xs text-muted-foreground">
                      Select which business units can receive budget allocations
                    </p>
                  </div>

                  {/* Selected Business Units Display */}
                  {selectedBusinessUnits.length > 0 && (
                    <div className="space-y-3">
                      <label className="block text-sm font-medium">Selected Units ({selectedBusinessUnits.length})</label>
                      <div className="flex flex-wrap gap-2">
                        {selectedBusinessUnits.map(unit => (
                          <Badge 
                            key={unit} 
                            variant="secondary" 
                            className="px-3 py-1 cursor-pointer hover:bg-destructive hover:text-destructive-foreground"
                            onClick={() => setSelectedBusinessUnits(selectedBusinessUnits.filter(u => u !== unit))}
                          >
                            {unit} ×
                          </Badge>
                        ))}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Click on a badge to remove it from active units
                      </p>
                    </div>
                  )}
                  
                  {/* Add New Business Unit */}
                  <div className="pt-4 border-t space-y-3">
                    <label className="block text-sm font-medium">Add New Business Unit</label>
                    <div className="flex items-center space-x-3">
                      <input 
                        type="text" 
                        placeholder="Enter new business unit name..." 
                        className="flex-1 p-2 border rounded-md" 
                        value={newBusinessUnit}
                        onChange={(e) => setNewBusinessUnit(e.target.value)}
                      />
                      <Button 
                        onClick={() => {
                          if (newBusinessUnit.trim() && !selectedBusinessUnits.includes(newBusinessUnit.trim())) {
                            setSelectedBusinessUnits([...selectedBusinessUnits, newBusinessUnit.trim()]);
                            setNewBusinessUnit('');
                          }
                        }}
                        disabled={!newBusinessUnit.trim() || selectedBusinessUnits.includes(newBusinessUnit.trim())}
                      >
                        <Plus className="h-4 w-4 mr-2" />
                        Add Unit
                      </Button>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Add custom business units not in the default list
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Data Management */}
            <Card>
              <CardHeader>
                <CardTitle>Data Management</CardTitle>
                <CardDescription>Backup, restore, and manage budget data</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-3">
                    <h4 className="font-medium">Backup & Restore</h4>
                    <div className="space-y-2">
                      <Button variant="outline" className="w-full justify-start">
                        <Calendar className="h-4 w-4 mr-2" />
                        Create Backup
                      </Button>
                      <Button variant="outline" className="w-full justify-start">
                        <Calendar className="h-4 w-4 mr-2" />
                        Restore from Backup
                      </Button>
                      <Button variant="outline" className="w-full justify-start">
                        <RefreshCw className="h-4 w-4 mr-2" />
                        Reset All Data
                      </Button>
                    </div>
                  </div>
                  
                  <div className="space-y-3">
                    <h4 className="font-medium">Data Retention</h4>
                    <div className="space-y-4">
                      <div>
                        <label className="block text-sm font-medium mb-2">Keep budget history for</label>
                        <select className="w-full p-2 border rounded-md">
                          <option value="1">1 Year</option>
                          <option value="2">2 Years</option>
                          <option value="5">5 Years</option>
                          <option value="forever">Forever</option>
                        </select>
                      </div>
                      
                      <div>
                        <label className="block text-sm font-medium mb-2">Archive old data after</label>
                        <select className="w-full p-2 border rounded-md">
                          <option value="6">6 Months</option>
                          <option value="12">12 Months</option>
                          <option value="24">24 Months</option>
                        </select>
                      </div>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Save Settings */}
            <div className="flex justify-end space-x-4">
              <Button variant="outline">Reset to Defaults</Button>
              <Button>
                <Settings className="h-4 w-4 mr-2" />
                Save Settings
              </Button>
            </div>
          </div>
        );

      default:
        return <div>Tab not found</div>;
    }
  };

  return (
    <div className="container mx-auto p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Budget Management</h1>
          <p className="text-muted-foreground">
            Manage your organization's budgets and allocations
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Button variant="outline" onClick={handleRefresh} disabled={loading}>
            <RefreshCw className={`h-4 w-4 mr-2 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          <Button>
            <Plus className="h-4 w-4 mr-2" />
            Add Budget
          </Button>
        </div>
      </div>

      {/* Tab Navigation */}
      <div className="border-b border-gray-200">
        <nav className="-mb-px flex space-x-8">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`group inline-flex items-center py-4 px-1 border-b-2 font-medium text-sm transition-colors ${
                  isActive
                    ? 'border-blue-500 text-blue-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
              >
                <Icon className={`mr-2 h-5 w-5 ${isActive ? 'text-blue-600' : 'text-gray-400 group-hover:text-gray-600'}`} />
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