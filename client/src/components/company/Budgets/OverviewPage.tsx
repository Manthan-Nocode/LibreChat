import React from 'react';
import { Building2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '~/components/ui/card';
import { Badge } from '~/components/ui/badge';
import { Button } from '~/components/ui/button';
import { useBudgetData, BudgetLoading, BudgetError } from './hooks';

export default function OverviewPage() {
  const navigate = useNavigate();
  const { loading, error, budgetData, refetch } = useBudgetData();

  if (loading) {
    return <BudgetLoading />;
  }

  if (error) {
    return <BudgetError error={error} onRetry={refetch} />;
  }

  const analytics = budgetData?.analytics || {};
  const budgets = budgetData?.budgets || [];

  return (
    <div className="min-h-screen bg-gradient-to-br from-background to-muted/20">
      <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        <div className="relative overflow-hidden border-0 bg-gradient-to-br from-purple-50/80 to-purple-100/40 dark:from-purple-900/30 dark:to-purple-800/20 rounded-lg shadow-sm hover:shadow-lg hover:scale-[1.02] transition-all duration-300 group">
          <div className="absolute inset-0 bg-gradient-to-br from-purple-500/5 to-transparent" />
          <div className="relative p-6">
            <p className="text-sm font-semibold text-gray-700/80 dark:text-gray-300/80 uppercase tracking-wider mb-2">Total Budgets</p>
            <div className="text-3xl font-bold text-gray-900 dark:text-white">{analytics.totalBudgets || budgets.length}</div>
            <Badge variant="secondary" className="mt-2">Active</Badge>
          </div>
        </div>
        <div className="relative overflow-hidden border-0 bg-gradient-to-br from-blue-50/80 to-blue-100/40 dark:from-blue-900/30 dark:to-blue-800/20 rounded-lg shadow-sm hover:shadow-lg hover:scale-[1.02] transition-all duration-300 group">
          <div className="absolute inset-0 bg-gradient-to-br from-blue-500/5 to-transparent" />
          <div className="relative p-6">
            <p className="text-sm font-semibold text-gray-700/80 dark:text-gray-300/80 uppercase tracking-wider mb-2">Total Allocated</p>
            <div className="text-3xl font-bold text-gray-900 dark:text-white">
              ${(analytics.totalAllocated || 
                budgets.reduce((sum, b) => sum + (b.allocations?.total || 0), 0)).toLocaleString()}
            </div>
            <p className="text-xs text-muted-foreground mt-2">This period</p>
          </div>
        </div>
        <div className="relative overflow-hidden border-0 bg-gradient-to-br from-green-50/80 to-green-100/40 dark:from-green-900/30 dark:to-green-800/20 rounded-lg shadow-sm hover:shadow-lg hover:scale-[1.02] transition-all duration-300 group">
          <div className="absolute inset-0 bg-gradient-to-br from-green-500/5 to-transparent" />
          <div className="relative p-6">
            <p className="text-sm font-semibold text-gray-700/80 dark:text-gray-300/80 uppercase tracking-wider mb-2">Used Budget</p>
            <div className="text-3xl font-bold text-gray-900 dark:text-white">
              ${(analytics.totalUsed || 
                budgets.reduce((sum, b) => sum + (b.usage?.total || 0), 0)).toLocaleString()}
            </div>
            <p className="text-xs text-muted-foreground mt-2">
              {(() => {
                const totalAlloc = analytics.totalAllocated || budgets.reduce((sum, b) => sum + (b.allocations?.total || 0), 0);
                const totalUsed = analytics.totalUsed || budgets.reduce((sum, b) => sum + (b.usage?.total || 0), 0);
                return totalAlloc > 0 ? Math.round((totalUsed / totalAlloc) * 100) : 0;
              })()}% of total
            </p>
          </div>
        </div>
        <div className="relative overflow-hidden border-0 bg-gradient-to-br from-orange-50/80 to-orange-100/40 dark:from-orange-900/30 dark:to-orange-800/20 rounded-lg shadow-sm hover:shadow-lg hover:scale-[1.02] transition-all duration-300 group">
          <div className="absolute inset-0 bg-gradient-to-br from-orange-500/5 to-transparent" />
          <div className="relative p-6">
            <p className="text-sm font-semibold text-gray-700/80 dark:text-gray-300/80 uppercase tracking-wider mb-2">Business Units</p>
            <div className="text-3xl font-bold text-gray-900 dark:text-white">
              {budgetData?.availableBusinessUnits?.length || 12}
            </div>
            <p className="text-xs text-muted-foreground mt-2">Available units</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="border-0 bg-gradient-to-br from-background to-muted/10 rounded-lg shadow-sm hover:shadow-md transition-all duration-300">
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
                  onClick={() => navigate('/d/company/budgets/management')}
                  className="mx-auto"
                >
                  Create Budget
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="border-0 bg-gradient-to-br from-background to-muted/10 rounded-lg shadow-sm hover:shadow-md transition-all duration-300">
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
    </div>
  );
}
