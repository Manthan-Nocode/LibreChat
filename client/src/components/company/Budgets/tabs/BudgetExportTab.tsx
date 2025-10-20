import { useState } from 'react';
import { 
  Download, 
  FileSpreadsheet, 
  Calendar, 
  Filter,
  CheckCircle,
  Clock,
  AlertTriangle
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '~/components/ui/card';
import { Button } from '~/components/ui/button';
import { Badge } from '~/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '~/components/ui/select';
import { Checkbox } from '~/components/ui/checkbox';
import { Alert, AlertDescription } from '~/components/ui/alert';

interface BudgetExportTabProps {
  budgetData: any;
  showToast: (toast: any) => void;
}

export default function BudgetExportTab({ budgetData, showToast }: BudgetExportTabProps) {
  const [exportFormat, setExportFormat] = useState('xlsx');
  const [exportPeriod, setExportPeriod] = useState('current');
  const [selectedUnits, setSelectedUnits] = useState<string[]>([]);
  const [includeAnalytics, setIncludeAnalytics] = useState(true);
  const [includeUsage, setIncludeUsage] = useState(true);
  const [includeAlerts, setIncludeAlerts] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  const businessUnits = [
    'Operations', 'Engineering', 'Marketing', 'Sales', 'HR', 'Finance',
    'IT', 'Legal', 'Research & Development', 'Customer Support', 
    'Product Management', 'Design'
  ];

  const handleExport = async () => {
    setIsExporting(true);
    try {
      const exportParams = new URLSearchParams({
        format: exportFormat,
        period: exportPeriod,
        includeAnalytics: includeAnalytics.toString(),
        includeUsage: includeUsage.toString(),
        includeAlerts: includeAlerts.toString()
      });

      if (selectedUnits.length > 0) {
        exportParams.append('units', selectedUnits.join(','));
      }

      const response = await fetch(`/api/company/budget/export?${exportParams}`, {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`
        }
      });

      if (!response.ok) {
        throw new Error(`Export failed: ${response.status}`);
      }

      // Get filename from response headers or create default
      const contentDisposition = response.headers.get('Content-Disposition');
      const filename = contentDisposition 
        ? contentDisposition.split('filename=')[1]?.replace(/"/g, '') 
        : `budgets_export_${new Date().toISOString().split('T')[0]}.${exportFormat}`;

      // Download the file
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.style.display = 'none';
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);

      showToast({
        message: 'Budget export completed successfully',
        status: 'success'
      });

    } catch (error: any) {
      showToast({
        message: `Export failed: ${error.message}`,
        status: 'error'
      });
    } finally {
      setIsExporting(false);
    }
  };

  const handleUnitSelection = (unit: string, checked: boolean) => {
    if (checked) {
      setSelectedUnits(prev => [...prev, unit]);
    } else {
      setSelectedUnits(prev => prev.filter(u => u !== unit));
    }
  };

  const selectAllUnits = () => {
    setSelectedUnits(businessUnits);
  };

  const deselectAllUnits = () => {
    setSelectedUnits([]);
  };

  // Calculate export preview statistics
  const totalBudgets = budgetData?.budgets?.length || 0;
  const filteredBudgets = selectedUnits.length > 0 
    ? budgetData?.budgets?.filter((b: any) => selectedUnits.includes(b.businessUnit)) || []
    : budgetData?.budgets || [];

  const exportStats = {
    totalRecords: filteredBudgets.length,
    totalBudget: filteredBudgets.reduce((sum: number, b: any) => sum + (b.allocations?.total || 0), 0),
    totalSpent: filteredBudgets.reduce((sum: number, b: any) => sum + (b.spent?.total || 0), 0),
    activeBudgets: filteredBudgets.filter((b: any) => b.status === 'active').length
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-2xl font-bold text-gray-900">Export & Reports</h2>
        <p className="text-gray-600">Generate and download budget reports in various formats</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Export Configuration */}
        <div className="lg:col-span-2 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Export Configuration</CardTitle>
              <CardDescription>Configure your budget export settings</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* Format and Period */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Export Format
                  </label>
                  <Select value={exportFormat} onValueChange={setExportFormat}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="xlsx">Excel (.xlsx)</SelectItem>
                      <SelectItem value="csv">CSV (.csv)</SelectItem>
                      <SelectItem value="pdf">PDF Report (.pdf)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Time Period
                  </label>
                  <Select value={exportPeriod} onValueChange={setExportPeriod}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="current">Current Period</SelectItem>
                      <SelectItem value="last_month">Last Month</SelectItem>
                      <SelectItem value="quarter">This Quarter</SelectItem>
                      <SelectItem value="year">This Year</SelectItem>
                      <SelectItem value="all">All Time</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Business Units Selection */}
              <div>
                <div className="flex items-center justify-between mb-3">
                  <label className="block text-sm font-medium text-gray-700">
                    Business Units
                  </label>
                  <div className="space-x-2">
                    <Button variant="outline" size="sm" onClick={selectAllUnits}>
                      Select All
                    </Button>
                    <Button variant="outline" size="sm" onClick={deselectAllUnits}>
                      Clear All
                    </Button>
                  </div>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                  {businessUnits.map(unit => (
                    <div key={unit} className="flex items-center space-x-2">
                      <Checkbox
                        id={unit}
                        checked={selectedUnits.includes(unit)}
                        onCheckedChange={(checked) => handleUnitSelection(unit, checked as boolean)}
                      />
                      <label htmlFor={unit} className="text-sm text-gray-700 cursor-pointer">
                        {unit}
                      </label>
                    </div>
                  ))}
                </div>
                {selectedUnits.length === 0 && (
                  <p className="text-sm text-blue-600 mt-2">
                    No units selected - will export all business units
                  </p>
                )}
              </div>

              {/* Export Options */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-3">
                  Include Additional Data
                </label>
                <div className="space-y-3">
                  <div className="flex items-center space-x-2">
                    <Checkbox
                      id="analytics"
                      checked={includeAnalytics}
                      onCheckedChange={setIncludeAnalytics}
                    />
                    <label htmlFor="analytics" className="text-sm text-gray-700 cursor-pointer">
                      Analytics and Summary Statistics
                    </label>
                  </div>

                  <div className="flex items-center space-x-2">
                    <Checkbox
                      id="usage"
                      checked={includeUsage}
                      onCheckedChange={setIncludeUsage}
                    />
                    <label htmlFor="usage" className="text-sm text-gray-700 cursor-pointer">
                      Usage Details and Trends
                    </label>
                  </div>

                  <div className="flex items-center space-x-2">
                    <Checkbox
                      id="alerts"
                      checked={includeAlerts}
                      onCheckedChange={setIncludeAlerts}
                    />
                    <label htmlFor="alerts" className="text-sm text-gray-700 cursor-pointer">
                      Alert History and Notifications
                    </label>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Quick Export Actions */}
          <Card>
            <CardHeader>
              <CardTitle>Quick Export Templates</CardTitle>
              <CardDescription>Pre-configured export options for common use cases</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <Button 
                  variant="outline" 
                  className="h-20 flex flex-col items-center justify-center space-y-2"
                  onClick={() => {
                    setExportFormat('xlsx');
                    setExportPeriod('current');
                    setIncludeAnalytics(true);
                    setIncludeUsage(true);
                    setIncludeAlerts(false);
                    setSelectedUnits([]);
                  }}
                >
                  <FileSpreadsheet className="h-6 w-6" />
                  <span className="text-sm">Executive Summary</span>
                </Button>

                <Button 
                  variant="outline" 
                  className="h-20 flex flex-col items-center justify-center space-y-2"
                  onClick={() => {
                    setExportFormat('csv');
                    setExportPeriod('quarter');
                    setIncludeAnalytics(false);
                    setIncludeUsage(true);
                    setIncludeAlerts(false);
                    setSelectedUnits([]);
                  }}
                >
                  <Calendar className="h-6 w-6" />
                  <span className="text-sm">Quarterly Report</span>
                </Button>

                <Button 
                  variant="outline" 
                  className="h-20 flex flex-col items-center justify-center space-y-2"
                  onClick={() => {
                    setExportFormat('pdf');
                    setExportPeriod('year');
                    setIncludeAnalytics(true);
                    setIncludeUsage(true);
                    setIncludeAlerts(true);
                    setSelectedUnits([]);
                  }}
                >
                  <Download className="h-6 w-6" />
                  <span className="text-sm">Annual Review</span>
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Export Preview and Action */}
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Export Preview</CardTitle>
              <CardDescription>Summary of data to be exported</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-gray-600">Total Records</span>
                  <Badge variant="outline">{exportStats.totalRecords}</Badge>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-sm text-gray-600">Total Budget</span>
                  <span className="text-sm font-medium">
                    ${exportStats.totalBudget.toLocaleString()}
                  </span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-sm text-gray-600">Total Spent</span>
                  <span className="text-sm font-medium">
                    ${exportStats.totalSpent.toLocaleString()}
                  </span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-sm text-gray-600">Active Budgets</span>
                  <Badge variant="default">{exportStats.activeBudgets}</Badge>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-sm text-gray-600">Business Units</span>
                  <span className="text-sm font-medium">
                    {selectedUnits.length > 0 ? selectedUnits.length : businessUnits.length}
                  </span>
                </div>
              </div>

              <div className="pt-4 border-t">
                <div className="space-y-2">
                  <div className="flex items-center space-x-2">
                    <CheckCircle className="h-4 w-4 text-green-500" />
                    <span className="text-sm">Budget data</span>
                  </div>
                  
                  {includeAnalytics && (
                    <div className="flex items-center space-x-2">
                      <CheckCircle className="h-4 w-4 text-green-500" />
                      <span className="text-sm">Analytics</span>
                    </div>
                  )}

                  {includeUsage && (
                    <div className="flex items-center space-x-2">
                      <CheckCircle className="h-4 w-4 text-green-500" />
                      <span className="text-sm">Usage data</span>
                    </div>
                  )}

                  {includeAlerts && (
                    <div className="flex items-center space-x-2">
                      <CheckCircle className="h-4 w-4 text-green-500" />
                      <span className="text-sm">Alert history</span>
                    </div>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Export Action</CardTitle>
            </CardHeader>
            <CardContent>
              <Button 
                onClick={handleExport}
                disabled={isExporting || exportStats.totalRecords === 0}
                className="w-full"
                size="lg"
              >
                {isExporting ? (
                  <>
                    <Clock className="h-4 w-4 mr-2 animate-spin" />
                    Exporting...
                  </>
                ) : (
                  <>
                    <Download className="h-4 w-4 mr-2" />
                    Export Budget Data
                  </>
                )}
              </Button>

              {exportStats.totalRecords === 0 && (
                <Alert className="mt-4">
                  <AlertTriangle className="h-4 w-4" />
                  <AlertDescription>
                    No data available for export with current filters.
                  </AlertDescription>
                </Alert>
              )}

              <p className="text-xs text-gray-500 mt-3 text-center">
                File will be downloaded automatically when ready
              </p>
            </CardContent>
          </Card>

          {/* Export History */}
          <Card>
            <CardHeader>
              <CardTitle>Recent Exports</CardTitle>
              <CardDescription>Your recent export history</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                <div className="flex items-center justify-between py-2 border-b">
                  <div>
                    <p className="text-sm font-medium">Executive Summary</p>
                    <p className="text-xs text-gray-500">Excel format • Today</p>
                  </div>
                  <Badge variant="outline" className="text-xs">
                    <CheckCircle className="h-3 w-3 mr-1" />
                    Complete
                  </Badge>
                </div>

                <div className="flex items-center justify-between py-2 border-b">
                  <div>
                    <p className="text-sm font-medium">Q4 Budget Report</p>
                    <p className="text-xs text-gray-500">PDF format • 2 days ago</p>
                  </div>
                  <Badge variant="outline" className="text-xs">
                    <CheckCircle className="h-3 w-3 mr-1" />
                    Complete
                  </Badge>
                </div>

                <div className="flex items-center justify-between py-2">
                  <div>
                    <p className="text-sm font-medium">Monthly Analysis</p>
                    <p className="text-xs text-gray-500">CSV format • 1 week ago</p>
                  </div>
                  <Badge variant="outline" className="text-xs">
                    <CheckCircle className="h-3 w-3 mr-1" />
                    Complete
                  </Badge>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}