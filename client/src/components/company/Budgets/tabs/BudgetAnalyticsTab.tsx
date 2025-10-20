import { useState } from 'react';
import { 
  BarChart3, 
  TrendingUp, 
  TrendingDown, 
  PieChart, 
  Calendar,
  DollarSign,
  Users,
  Building2,
  Activity,
  RefreshCw
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '~/components/ui/card';
import { Button } from '~/components/ui/button';
import { Badge } from '~/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '~/components/ui/select';

interface BudgetAnalyticsTabProps {
  budgetData: any;
  onRefresh: () => void;
}

export default function BudgetAnalyticsTab({ budgetData, onRefresh }: BudgetAnalyticsTabProps) {
  const [selectedPeriod, setSelectedPeriod] = useState('current');
  const [selectedView, setSelectedView] = useState('overview');

  if (!budgetData) {
    return (
      <div className="text-center py-8">
        <p className="text-gray-500">No analytics data available</p>
        <Button onClick={onRefresh} variant="outline" className="mt-4">
          <RefreshCw className="h-4 w-4 mr-2" />
          Refresh Data
        </Button>
      </div>
    );
  }

  const { budgets, analytics } = budgetData;

  // Calculate analytics data
  const totalBudget = analytics.totalBudget || 0;
  const totalSpent = analytics.totalSpent || 0;
  const totalRemaining = totalBudget - totalSpent;
  const spentPercentage = totalBudget > 0 ? (totalSpent / totalBudget) * 100 : 0;

  // Group budgets by business unit
  const budgetsByUnit = budgets.reduce((acc: any, budget: any) => {
    if (!acc[budget.businessUnit]) {
      acc[budget.businessUnit] = {
        unit: budget.businessUnit,
        totalBudget: 0,
        totalSpent: 0,
        budgetCount: 0,
        averageUsage: 0
      };
    }
    acc[budget.businessUnit].totalBudget += budget.allocations?.total || 0;
    acc[budget.businessUnit].totalSpent += budget.spent?.total || 0;
    acc[budget.businessUnit].budgetCount += 1;
    return acc;
  }, {});

  // Calculate usage percentages
  Object.values(budgetsByUnit).forEach((unit: any) => {
    unit.averageUsage = unit.totalBudget > 0 ? (unit.totalSpent / unit.totalBudget) * 100 : 0;
  });

  const sortedUnits = Object.values(budgetsByUnit).sort((a: any, b: any) => b.totalSpent - a.totalSpent);

  // Monthly spending trend (mock data for visualization)
  const monthlyTrend = [
    { month: 'Oct', budget: 53000, spent: 32000 },
    { month: 'Nov', budget: 53000, spent: 28000 },
    { month: 'Dec', budget: 53000, spent: totalSpent },
  ];

  // Budget allocation breakdown
  const allocationBreakdown = budgets.reduce(
    (acc: any, budget: any) => {
      acc.premium += budget.allocations?.premium || 0;
      acc.costOptimized += budget.allocations?.costOptimized || 0;
      acc.emergency += budget.allocations?.emergency || 0;
      return acc;
    },
    { premium: 0, costOptimized: 0, emergency: 0 }
  );

  const totalAllocations = allocationBreakdown.premium + allocationBreakdown.costOptimized + allocationBreakdown.emergency;

  return (
    <div className="space-y-6">
      {/* Header with Controls */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Budget Analytics</h2>
          <p className="text-gray-600">Detailed insights and spending analysis</p>
        </div>
        <div className="flex items-center space-x-3">
          <Select value={selectedPeriod} onValueChange={setSelectedPeriod}>
            <SelectTrigger className="w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="current">Current Period</SelectItem>
              <SelectItem value="last_month">Last Month</SelectItem>
              <SelectItem value="quarter">This Quarter</SelectItem>
              <SelectItem value="year">This Year</SelectItem>
            </SelectContent>
          </Select>

          <Select value={selectedView} onValueChange={setSelectedView}>
            <SelectTrigger className="w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="overview">Overview</SelectItem>
              <SelectItem value="units">By Units</SelectItem>
              <SelectItem value="trends">Trends</SelectItem>
              <SelectItem value="allocations">Allocations</SelectItem>
            </SelectContent>
          </Select>

          <Button variant="outline" onClick={onRefresh}>
            <RefreshCw className="h-4 w-4 mr-2" />
            Refresh
          </Button>
        </div>
      </div>

      {/* Key Performance Indicators */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Budget Utilization</CardTitle>
            <Activity className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{spentPercentage.toFixed(1)}%</div>
            <div className="w-full bg-gray-200 rounded-full h-2 mt-2">
              <div 
                className={`h-2 rounded-full ${
                  spentPercentage > 90 ? 'bg-red-500' :
                  spentPercentage > 75 ? 'bg-yellow-500' :
                  'bg-green-500'
                }`}
                style={{ width: `${Math.min(spentPercentage, 100)}%` }}
              />
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              ${totalSpent.toLocaleString()} of ${totalBudget.toLocaleString()}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Average per Unit</CardTitle>
            <Building2 className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              ${Object.keys(budgetsByUnit).length > 0 
                ? Math.round(totalBudget / Object.keys(budgetsByUnit).length).toLocaleString()
                : '0'
              }
            </div>
            <p className="text-xs text-muted-foreground">
              Per business unit
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Top Spender</CardTitle>
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-lg font-bold">
              {sortedUnits[0]?.unit || 'N/A'}
            </div>
            <p className="text-xs text-muted-foreground">
              ${(sortedUnits[0]?.totalSpent || 0).toLocaleString()} spent
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Efficiency Score</CardTitle>
            <BarChart3 className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {Math.round((100 - spentPercentage) + (sortedUnits.length > 0 ? 
                sortedUnits.reduce((acc: number, unit: any) => acc + (100 - unit.averageUsage), 0) / sortedUnits.length 
                : 0)) / 2}%
            </div>
            <p className="text-xs text-muted-foreground">
              Budget efficiency
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Main Analytics Content */}
      {selectedView === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Spending by Business Unit</CardTitle>
              <CardDescription>Total spending across all business units</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {sortedUnits.slice(0, 8).map((unit: any, index) => (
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
                        {unit.averageUsage.toFixed(1)}% used
                      </p>
                      <div className="w-20 bg-gray-200 rounded-full h-2 mt-1">
                        <div 
                          className={`h-2 rounded-full ${
                            unit.averageUsage > 90 ? 'bg-red-500' :
                            unit.averageUsage > 75 ? 'bg-yellow-500' :
                            'bg-green-500'
                          }`}
                          style={{ width: `${Math.min(unit.averageUsage, 100)}%` }}
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Budget Allocation Breakdown</CardTitle>
              <CardDescription>Distribution of budget types</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-3">
                    <div className="w-4 h-4 bg-blue-500 rounded"></div>
                    <span>Premium Models</span>
                  </div>
                  <div className="text-right">
                    <p className="font-medium">${allocationBreakdown.premium.toLocaleString()}</p>
                    <p className="text-sm text-gray-500">
                      {totalAllocations > 0 ? ((allocationBreakdown.premium / totalAllocations) * 100).toFixed(1) : 0}%
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-3">
                    <div className="w-4 h-4 bg-green-500 rounded"></div>
                    <span>Cost-Optimized</span>
                  </div>
                  <div className="text-right">
                    <p className="font-medium">${allocationBreakdown.costOptimized.toLocaleString()}</p>
                    <p className="text-sm text-gray-500">
                      {totalAllocations > 0 ? ((allocationBreakdown.costOptimized / totalAllocations) * 100).toFixed(1) : 0}%
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-3">
                    <div className="w-4 h-4 bg-orange-500 rounded"></div>
                    <span>Emergency Fund</span>
                  </div>
                  <div className="text-right">
                    <p className="font-medium">${allocationBreakdown.emergency.toLocaleString()}</p>
                    <p className="text-sm text-gray-500">
                      {totalAllocations > 0 ? ((allocationBreakdown.emergency / totalAllocations) * 100).toFixed(1) : 0}%
                    </p>
                  </div>
                </div>

                {/* Visual representation */}
                <div className="mt-6">
                  <div className="w-full bg-gray-200 rounded-full h-4 flex overflow-hidden">
                    <div 
                      className="bg-blue-500 h-4"
                      style={{ width: `${totalAllocations > 0 ? (allocationBreakdown.premium / totalAllocations) * 100 : 0}%` }}
                    />
                    <div 
                      className="bg-green-500 h-4"
                      style={{ width: `${totalAllocations > 0 ? (allocationBreakdown.costOptimized / totalAllocations) * 100 : 0}%` }}
                    />
                    <div 
                      className="bg-orange-500 h-4"
                      style={{ width: `${totalAllocations > 0 ? (allocationBreakdown.emergency / totalAllocations) * 100 : 0}%` }}
                    />
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {selectedView === 'trends' && (
        <Card>
          <CardHeader>
            <CardTitle>Spending Trends</CardTitle>
            <CardDescription>Monthly budget vs spending comparison</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {monthlyTrend.map((month, index) => (
                <div key={month.month} className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-medium">{month.month} 2024</span>
                    <div className="text-right">
                      <span className="text-sm text-gray-500">
                        ${month.spent.toLocaleString()} / ${month.budget.toLocaleString()}
                      </span>
                      <span className="ml-2 text-sm font-medium">
                        {((month.spent / month.budget) * 100).toFixed(1)}%
                      </span>
                    </div>
                  </div>
                  <div className="w-full bg-gray-200 rounded-full h-3">
                    <div className="relative">
                      <div 
                        className="bg-blue-500 h-3 rounded-full"
                        style={{ width: `${(month.spent / month.budget) * 100}%` }}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {selectedView === 'units' && (
        <Card>
          <CardHeader>
            <CardTitle>Detailed Unit Analysis</CardTitle>
            <CardDescription>Comprehensive breakdown by business unit</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b">
                    <th className="text-left py-2">Business Unit</th>
                    <th className="text-right py-2">Total Budget</th>
                    <th className="text-right py-2">Spent</th>
                    <th className="text-right py-2">Remaining</th>
                    <th className="text-center py-2">Usage %</th>
                    <th className="text-center py-2">Efficiency</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedUnits.map((unit: any) => (
                    <tr key={unit.unit} className="border-b hover:bg-gray-50">
                      <td className="py-3 font-medium">{unit.unit}</td>
                      <td className="py-3 text-right">${unit.totalBudget.toLocaleString()}</td>
                      <td className="py-3 text-right">${unit.totalSpent.toLocaleString()}</td>
                      <td className="py-3 text-right">${(unit.totalBudget - unit.totalSpent).toLocaleString()}</td>
                      <td className="py-3 text-center">
                        <Badge 
                          variant={
                            unit.averageUsage > 90 ? 'destructive' :
                            unit.averageUsage > 75 ? 'secondary' :
                            'default'
                          }
                        >
                          {unit.averageUsage.toFixed(1)}%
                        </Badge>
                      </td>
                      <td className="py-3 text-center">
                        <Badge variant="outline">
                          {(100 - unit.averageUsage).toFixed(0)}%
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Budget Health Score</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-center">
              <div className={`text-3xl font-bold ${
                spentPercentage < 75 ? 'text-green-600' :
                spentPercentage < 90 ? 'text-yellow-600' :
                'text-red-600'
              }`}>
                {spentPercentage < 75 ? 'Excellent' :
                 spentPercentage < 90 ? 'Good' :
                 'Attention Needed'}
              </div>
              <p className="text-sm text-gray-500 mt-2">
                Overall budget health
              </p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Most Efficient Unit</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-center">
              <div className="text-2xl font-bold text-green-600">
                {sortedUnits.reduce((best: any, unit: any) => 
                  !best || unit.averageUsage < best.averageUsage ? unit : best, null
                )?.unit || 'N/A'}
              </div>
              <p className="text-sm text-gray-500 mt-2">
                Lowest spending ratio
              </p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Needs Attention</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-center">
              <div className="text-2xl font-bold text-red-600">
                {sortedUnits.filter((unit: any) => unit.averageUsage > 90).length}
              </div>
              <p className="text-sm text-gray-500 mt-2">
                Units over 90% budget
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}