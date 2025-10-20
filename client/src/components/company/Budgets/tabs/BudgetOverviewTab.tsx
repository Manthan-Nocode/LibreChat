import { useState } from 'react';
import { 
  BarChart3, 
  DollarSign, 
  TrendingUp, 
  TrendingDown, 
  Building2, 
  Calendar, 
  AlertTriangle, 
  CheckCircle,
  RefreshCw 
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '~/components/ui/card';
import { Button } from '~/components/ui/button';
import { Badge } from '~/components/ui/badge';
import { Alert, AlertDescription } from '~/components/ui/alert';

interface BudgetOverviewTabProps {
  budgetData: any;
  onRefresh: () => void;
}

export default function BudgetOverviewTab({ budgetData, onRefresh }: BudgetOverviewTabProps) {
  const [selectedPeriod, setSelectedPeriod] = useState('current');

  if (!budgetData) {
    return (
      <div className="space-y-6">
        <Alert>
          <AlertTriangle className="h-4 w-4" />
          <AlertDescription>
            No budget data available. Please check your connection or try refreshing.
          </AlertDescription>
        </Alert>
        <Button onClick={onRefresh} variant="outline">
          <RefreshCw className="h-4 w-4 mr-2" />
          Refresh Data
        </Button>
      </div>
    );
  }

  const { budgets, analytics, pagination } = budgetData;

  // Calculate summary statistics
  const totalBudget = analytics.totalBudget || 0;
  const totalSpent = analytics.totalSpent || 0;
  const totalRemaining = totalBudget - totalSpent;
  const spentPercentage = totalBudget > 0 ? (totalSpent / totalBudget) * 100 : 0;

  // Get active budgets
  const activeBudgets = budgets.filter((budget: any) => budget.status === 'active');
  const frozenBudgets = budgets.filter((budget: any) => budget.status === 'frozen');
  const exceedingBudgets = budgets.filter((budget: any) => 
    budget.spent?.total > budget.allocations?.total * 0.9
  );

  // Group budgets by business unit for quick view
  const budgetsByUnit = budgets.reduce((acc: any, budget: any) => {
    if (!acc[budget.businessUnit]) {
      acc[budget.businessUnit] = [];
    }
    acc[budget.businessUnit].push(budget);
    return acc;
  }, {});

  const topSpenders = Object.entries(budgetsByUnit)
    .map(([unit, unitBudgets]: [string, any]) => ({
      unit,
      totalBudget: unitBudgets.reduce((sum: number, b: any) => sum + (b.allocations?.total || 0), 0),
      totalSpent: unitBudgets.reduce((sum: number, b: any) => sum + (b.spent?.total || 0), 0),
      budgetCount: unitBudgets.length
    }))
    .sort((a, b) => b.totalSpent - a.totalSpent)
    .slice(0, 5);

  return (
    <div className="space-y-6">
      {/* Header with Period Selector */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Budget Overview</h2>
          <p className="text-gray-600">Comprehensive view of all budget activities</p>
        </div>
        <div className="flex items-center space-x-3">
          <select 
            value={selectedPeriod}
            onChange={(e) => setSelectedPeriod(e.target.value)}
            className="px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="current">Current Period</option>
            <option value="last_month">Last Month</option>
            <option value="quarter">This Quarter</option>
            <option value="year">This Year</option>
          </select>
          <Button variant="outline" onClick={onRefresh}>
            <RefreshCw className="h-4 w-4 mr-2" />
            Refresh
          </Button>
        </div>
      </div>

      {/* Key Metrics Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Budget</CardTitle>
            <DollarSign className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">${totalBudget.toLocaleString()}</div>
            <p className="text-xs text-muted-foreground">
              Across {pagination.total} budgets
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Spent</CardTitle>
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">${totalSpent.toLocaleString()}</div>
            <p className="text-xs text-muted-foreground">
              {spentPercentage.toFixed(1)}% of total budget
            </p>
            <div className="mt-2 w-full bg-gray-200 rounded-full h-2">
              <div 
                className="bg-blue-600 h-2 rounded-full" 
                style={{ width: `${Math.min(spentPercentage, 100)}%` }}
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Remaining</CardTitle>
            <TrendingDown className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">${totalRemaining.toLocaleString()}</div>
            <p className="text-xs text-muted-foreground">
              {(100 - spentPercentage).toFixed(1)}% remaining
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Business Units</CardTitle>
            <Building2 className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{Object.keys(budgetsByUnit).length}</div>
            <p className="text-xs text-muted-foreground">
              {activeBudgets.length} active budgets
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Status Overview */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Budget Status Summary</CardTitle>
            <CardDescription>Current status of all budgets</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <CheckCircle className="h-4 w-4 text-green-500" />
                <span>Active Budgets</span>
              </div>
              <Badge variant="secondary">{activeBudgets.length}</Badge>
            </div>

            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <AlertTriangle className="h-4 w-4 text-yellow-500" />
                <span>Frozen Budgets</span>
              </div>
              <Badge variant="outline">{frozenBudgets.length}</Badge>
            </div>

            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <TrendingUp className="h-4 w-4 text-red-500" />
                <span>Near Limit (&gt;90%)</span>
              </div>
              <Badge variant="destructive">{exceedingBudgets.length}</Badge>
            </div>

            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <Calendar className="h-4 w-4 text-blue-500" />
                <span>This Month</span>
              </div>
              <Badge variant="default">
                {budgets.filter((b: any) => {
                  const now = new Date();
                  const budgetMonth = new Date(b.period?.start).getMonth();
                  return budgetMonth === now.getMonth();
                }).length}
              </Badge>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Top Spending Units</CardTitle>
            <CardDescription>Business units with highest spending</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {topSpenders.map((unit, index) => (
                <div key={unit.unit} className="flex items-center justify-between">
                  <div className="flex items-center space-x-3">
                    <div className="w-8 h-8 bg-blue-100 rounded-full flex items-center justify-center">
                      <span className="text-sm font-medium text-blue-600">
                        {index + 1}
                      </span>
                    </div>
                    <div>
                      <p className="font-medium">{unit.unit}</p>
                      <p className="text-sm text-gray-500">
                        {unit.budgetCount} budget{unit.budgetCount !== 1 ? 's' : ''}
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="font-medium">${unit.totalSpent.toLocaleString()}</p>
                    <p className="text-sm text-gray-500">
                      ${unit.totalBudget.toLocaleString()} total
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Recent Budgets Table */}
      <Card>
        <CardHeader>
          <CardTitle>Recent Budget Activity</CardTitle>
          <CardDescription>Latest budget updates and changes</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b">
                  <th className="text-left py-2">Business Unit</th>
                  <th className="text-left py-2">Period</th>
                  <th className="text-right py-2">Allocated</th>
                  <th className="text-right py-2">Spent</th>
                  <th className="text-right py-2">Remaining</th>
                  <th className="text-center py-2">Status</th>
                  <th className="text-center py-2">Usage</th>
                </tr>
              </thead>
              <tbody>
                {budgets.slice(0, 10).map((budget: any) => {
                  const usagePercentage = budget.allocations?.total > 0 
                    ? (budget.spent?.total / budget.allocations?.total) * 100 
                    : 0;
                  
                  return (
                    <tr key={budget._id} className="border-b hover:bg-gray-50">
                      <td className="py-3 font-medium">{budget.businessUnit}</td>
                      <td className="py-3 text-gray-600">
                        {budget.period?.month}/{budget.period?.year}
                      </td>
                      <td className="py-3 text-right">
                        ${(budget.allocations?.total || 0).toLocaleString()}
                      </td>
                      <td className="py-3 text-right">
                        ${(budget.spent?.total || 0).toLocaleString()}
                      </td>
                      <td className="py-3 text-right">
                        ${(budget.remaining?.total || 0).toLocaleString()}
                      </td>
                      <td className="py-3 text-center">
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
                      <td className="py-3 text-center">
                        <div className="flex items-center justify-center space-x-2">
                          <span className="text-sm text-gray-600">
                            {usagePercentage.toFixed(0)}%
                          </span>
                          <div className="w-16">
                            <div className="w-full bg-gray-200 rounded-full h-1">
                              <div 
                                className="bg-blue-600 h-1 rounded-full" 
                                style={{ width: `${Math.min(usagePercentage, 100)}%` }}
                              />
                            </div>
                          </div>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          
          {budgets.length > 10 && (
            <div className="mt-4 text-center">
              <Button variant="outline">
                View All Budgets
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}