import React from 'react';
import { Calendar, TrendingUp, Building2, BarChart } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '~/components/ui/card';
import { Button } from '~/components/ui/button';
import { useBudgetData, BudgetLoading, BudgetError, useBudgetExport } from './hooks';

export default function ExportPage() {
  const { loading, error, budgetData, refetch } = useBudgetData();
  const { exportBudgets } = useBudgetExport();

  if (loading) {
    return <BudgetLoading />;
  }

  if (error) {
    return <BudgetError error={error} onRetry={refetch} />;
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-background to-muted/20">
      <div className="space-y-6">
      {/* Export Options */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="border-0 bg-gradient-to-br from-background to-muted/10 rounded-lg shadow-sm hover:shadow-md transition-all duration-300">
          <CardHeader>
            <CardTitle>Quick Export</CardTitle>
            <CardDescription>Export current budget data in various formats</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 gap-3">
              <Button 
                variant="outline" 
                className="justify-start shadow-sm hover:shadow-md transition-all duration-200"
                onClick={() => exportBudgets('xlsx')}
              >
                <Calendar className="h-4 w-4 mr-2" />
                Export All Budgets (Excel)
              </Button>
              <Button 
                variant="outline" 
                className="justify-start shadow-sm hover:shadow-md transition-all duration-200"
                onClick={() => exportBudgets('csv')}
              >
                <Calendar className="h-4 w-4 mr-2" />
                Export All Budgets (CSV)
              </Button>
              <Button 
                variant="outline" 
                className="justify-start shadow-sm hover:shadow-md transition-all duration-200"
                onClick={() => exportBudgets('pdf')}
              >
                <Calendar className="h-4 w-4 mr-2" />
                Export Budget Summary (PDF)
              </Button>
              <Button variant="outline" className="justify-start shadow-sm hover:shadow-md transition-all duration-200">
                <TrendingUp className="h-4 w-4 mr-2" />
                Export Analytics Report
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card className="border-0 bg-gradient-to-br from-background to-muted/10 rounded-lg shadow-sm hover:shadow-md transition-all duration-300">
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
            <Button className="w-full shadow-sm hover:shadow-md transition-all duration-200">
              <Calendar className="h-4 w-4 mr-2" />
              Generate Custom Export
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* Export History */}
      <Card className="border-0 bg-gradient-to-br from-background to-muted/10 rounded-lg shadow-sm hover:shadow-md transition-all duration-300">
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
                  <Button variant="outline" size="sm" className="shadow-sm hover:shadow-md transition-all duration-200">
                    Download
                  </Button>
                  <Button variant="outline" size="sm" className="shadow-sm hover:shadow-md transition-all duration-200">
                    Share
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Export Templates */}
      <Card className="border-0 bg-gradient-to-br from-background to-muted/10 rounded-lg shadow-sm hover:shadow-md transition-all duration-300">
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
                <div key={index} className="p-4 border rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800 cursor-pointer transition-all duration-200">
                  <div className="flex items-center space-x-3 mb-2">
                    <Icon className="h-5 w-5 text-blue-600" />
                    <h4 className="font-medium">{template.name}</h4>
                  </div>
                  <p className="text-sm text-muted-foreground mb-3">{template.desc}</p>
                  <Button variant="outline" size="sm" className="w-full shadow-sm hover:shadow-md transition-all duration-200">
                    Use Template
                  </Button>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>
      </div>
    </div>
  );
}
