import React from 'react';
import { Plus, Activity } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '~/components/ui/card';
import { Badge } from '~/components/ui/badge';
import { Button } from '~/components/ui/button';
import { useBudgetData, BudgetLoading, BudgetError } from './hooks';

export default function ManagementPage() {
  const { loading, error, budgetData, refetch } = useBudgetData();

  if (loading) {
    return <BudgetLoading />;
  }

  if (error) {
    return <BudgetError error={error} onRetry={refetch} />;
  }

  const managementBudgets = budgetData?.budgets || [];

  return (
    <div className="min-h-screen bg-gradient-to-br from-background to-muted/20">
      <div className="space-y-6">
      {/* Create Budget Section */}
      <Card className="border-0 bg-gradient-to-br from-background to-muted/10 rounded-lg shadow-sm hover:shadow-md transition-all duration-300">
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
      <Card className="border-0 bg-gradient-to-br from-background to-muted/10 rounded-lg shadow-sm hover:shadow-md transition-all duration-300">
        <CardHeader>
          <div className="flex justify-between items-center">
            <div>
              <CardTitle>Existing Budgets</CardTitle>
              <CardDescription>Manage your current budget allocations</CardDescription>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" className="shadow-sm hover:shadow-md transition-all duration-200">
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
    </div>
  );
}
