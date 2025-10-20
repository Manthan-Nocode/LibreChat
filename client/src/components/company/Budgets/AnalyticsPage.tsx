import React, { useState } from 'react';
import { BarChart, Calendar, DollarSign, TrendingUp, Building2, Calculator } from 'lucide-react';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '~/components/ui/card';
import { Badge } from '~/components/ui/badge';
import { useBudgetData, BudgetLoading, BudgetError } from './hooks';

export default function AnalyticsPage() {
  const { loading, error, budgetData, refetch } = useBudgetData();
  const [selectedBusinessUnits] = useState<string[]>(['Operations', 'Engineering', 'Marketing', 'Sales']);

  if (loading) {
    return <BudgetLoading />;
  }

  if (error) {
    return <BudgetError error={error} onRetry={refetch} />;
  }

  // Calculate values from budget data
  const currentPlan = 'pro';
  const totalUsers = 150;
  const currentMonthCost = Math.round(totalUsers * 45); // $45 per user for pro plan
  const annualCost = currentMonthCost * 12;
  const annualSavings = Math.round(annualCost * 0.15); // 15% annual savings

  // Business unit costs
  const businessUnitCosts = selectedBusinessUnits.map((unit, index) => {
    const userCount = [50, 40, 30, 30, 25, 20, 15, 15, 10, 10, 8, 5][index] || 10;
    return {
      name: unit,
      value: Math.round(userCount * 45),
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

  const growthRate = monthlyTrends.length > 1 
    ? Math.round(((monthlyTrends[monthlyTrends.length - 1].cost - monthlyTrends[0].cost) / monthlyTrends[0].cost) * 100)
    : 0;

  return (
    <div className="min-h-screen bg-gradient-to-br from-background to-muted/20">
      <div className="space-y-6">
      {/* Budget Overview */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="relative overflow-hidden border-0 bg-gradient-to-br from-purple-50/80 to-purple-100/40 dark:from-purple-900/30 dark:to-purple-800/20 rounded-lg shadow-sm hover:shadow-lg hover:scale-[1.02] transition-all duration-300 group">
          <div className="absolute inset-0 bg-gradient-to-br from-purple-500/5 to-transparent" />
          <div className="relative p-6">
            <div className="flex items-center justify-between">
              <div className="space-y-2">
                <p className="text-sm font-semibold text-gray-700/80 dark:text-gray-300/80 uppercase tracking-wider">Monthly Budget</p>
                <p className="text-3xl font-bold text-gray-900 dark:text-white">${currentMonthCost.toLocaleString()}</p>
                <p className="text-xs text-muted-foreground">Current month spending</p>
              </div>
              <div className="p-2 bg-purple-500/10 dark:bg-purple-400/10 rounded-full group-hover:bg-purple-500/20 transition-colors duration-200">
                <TrendingUp className="h-6 w-6 text-purple-600 dark:text-purple-400" />
              </div>
            </div>
          </div>
        </div>

        <div className="relative overflow-hidden border-0 bg-gradient-to-br from-blue-50/80 to-blue-100/40 dark:from-blue-900/30 dark:to-blue-800/20 rounded-lg shadow-sm hover:shadow-lg hover:scale-[1.02] transition-all duration-300 group">
          <div className="absolute inset-0 bg-gradient-to-br from-blue-500/5 to-transparent" />
          <div className="relative p-6">
            <div className="flex items-center justify-between">
              <div className="space-y-2">
                <p className="text-sm font-semibold text-gray-700/80 dark:text-gray-300/80 uppercase tracking-wider">Annual Projection</p>
                <p className="text-3xl font-bold text-gray-900 dark:text-white">${annualCost.toLocaleString()}</p>
                <p className="text-xs text-muted-foreground">12 month projection</p>
              </div>
              <div className="p-2 bg-blue-500/10 dark:bg-blue-400/10 rounded-full group-hover:bg-blue-500/20 transition-colors duration-200">
                <Calendar className="h-6 w-6 text-blue-600 dark:text-blue-400" />
              </div>
            </div>
          </div>
        </div>

        <div className="relative overflow-hidden border-0 bg-gradient-to-br from-green-50/80 to-green-100/40 dark:from-green-900/30 dark:to-green-800/20 rounded-lg shadow-sm hover:shadow-lg hover:scale-[1.02] transition-all duration-300 group">
          <div className="absolute inset-0 bg-gradient-to-br from-green-500/5 to-transparent" />
          <div className="relative p-6">
            <div className="flex items-center justify-between">
              <div className="space-y-2">
                <p className="text-sm font-semibold text-gray-700/80 dark:text-gray-300/80 uppercase tracking-wider">Potential Savings</p>
                <p className="text-3xl font-bold text-green-600 dark:text-green-400">${annualSavings.toLocaleString()}</p>
                <p className="text-xs text-muted-foreground">Annual billing discount</p>
              </div>
              <div className="p-2 bg-green-500/10 dark:bg-green-400/10 rounded-full group-hover:bg-green-500/20 transition-colors duration-200">
                <DollarSign className="h-6 w-6 text-green-600 dark:text-green-400" />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Budget Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Monthly Trends Chart */}
        <Card className="border-0 bg-gradient-to-br from-background to-muted/10 rounded-lg shadow-sm hover:shadow-md transition-all duration-300">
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
        <Card className="border-0 bg-gradient-to-br from-background to-muted/10 rounded-lg shadow-sm hover:shadow-md transition-all duration-300">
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
      <Card className="border-0 bg-gradient-to-br from-background to-muted/10 rounded-lg shadow-sm hover:shadow-md transition-all duration-300">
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
    </div>
  );
}
