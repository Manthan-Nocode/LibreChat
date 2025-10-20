import { useState } from 'react';
import { 
  Settings, 
  Bell, 
  Shield, 
  Users,
  DollarSign,
  Save,
  RefreshCw,
  AlertTriangle,
  CheckCircle
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '~/components/ui/card';
import { Button } from '~/components/ui/button';
import { Badge } from '~/components/ui/badge';
import { Input } from '~/components/ui/input';
import { Label } from '~/components/ui/label';
import { Alert, AlertDescription } from '~/components/ui/alert';

interface BudgetSettingsTabProps {
  budgetData: any;
  onRefresh: () => void;
  showToast: (toast: any) => void;
}

export default function BudgetSettingsTab({ budgetData, onRefresh, showToast }: BudgetSettingsTabProps) {
  const [globalSettings, setGlobalSettings] = useState({
    autoCreateBudgets: true,
    defaultBudgetPeriod: 'monthly',
    defaultWarningThreshold: 75,
    defaultCriticalThreshold: 90,
    defaultEmergencyThreshold: 95,
    allowBudgetOverrun: false,
    autoFreezeOnOverrun: true,
    notificationEmail: 'admin@extensionlabs.com',
    defaultAllocationRatio: {
      premium: 30,
      costOptimized: 70,
      emergency: 10
    }
  });

  const [isSaving, setIsSaving] = useState(false);

  const handleSaveSettings = async () => {
    setIsSaving(true);
    try {
      // Since this is a mock interface, we'll simulate saving
      await new Promise(resolve => setTimeout(resolve, 1000));
      
      showToast({
        message: 'Budget settings saved successfully',
        status: 'success'
      });

    } catch (error: any) {
      showToast({
        message: `Error saving settings: ${error.message}`,
        status: 'error'
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-2xl font-bold text-gray-900">Budget Settings</h2>
        <p className="text-gray-600">Configure global budget management settings and policies</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Global Settings */}
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center space-x-2">
                <Settings className="h-5 w-5" />
                <span>General Settings</span>
              </CardTitle>
              <CardDescription>Configure default budget behavior</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <Label htmlFor="defaultPeriod">Default Budget Period</Label>
                <select 
                  id="defaultPeriod"
                  value={globalSettings.defaultBudgetPeriod}
                  onChange={(e) => setGlobalSettings(prev => ({ ...prev, defaultBudgetPeriod: e.target.value }))}
                  className="w-full mt-1 px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="monthly">Monthly</option>
                  <option value="semester">Semester</option>
                  <option value="yearly">Yearly</option>
                </select>
              </div>

              <div className="flex items-center space-x-3">
                <input
                  type="checkbox"
                  id="autoCreate"
                  checked={globalSettings.autoCreateBudgets}
                  onChange={(e) => setGlobalSettings(prev => ({ ...prev, autoCreateBudgets: e.target.checked }))}
                  className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                />
                <div>
                  <Label htmlFor="autoCreate">Auto-create budgets for new business units</Label>
                  <p className="text-sm text-gray-500">Automatically create default budgets when new units are added</p>
                </div>
              </div>

              <div className="flex items-center space-x-3">
                <input
                  type="checkbox"
                  id="allowOverrun"
                  checked={globalSettings.allowBudgetOverrun}
                  onChange={(e) => setGlobalSettings(prev => ({ ...prev, allowBudgetOverrun: e.target.checked }))}
                  className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                />
                <div>
                  <Label htmlFor="allowOverrun">Allow budget overrun</Label>
                  <p className="text-sm text-gray-500">Permit spending beyond allocated budget</p>
                </div>
              </div>

              <div className="flex items-center space-x-3">
                <input
                  type="checkbox"
                  id="autoFreeze"
                  checked={globalSettings.autoFreezeOnOverrun}
                  onChange={(e) => setGlobalSettings(prev => ({ ...prev, autoFreezeOnOverrun: e.target.checked }))}
                  className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                />
                <div>
                  <Label htmlFor="autoFreeze">Auto-freeze on budget overrun</Label>
                  <p className="text-sm text-gray-500">Automatically freeze budgets when exceeded</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center space-x-2">
                <Bell className="h-5 w-5" />
                <span>Alert Thresholds</span>
              </CardTitle>
              <CardDescription>Set default alert thresholds for all budgets</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <Label htmlFor="warningThreshold">Warning Threshold (%)</Label>
                <Input
                  id="warningThreshold"
                  type="number"
                  value={globalSettings.defaultWarningThreshold}
                  onChange={(e) => setGlobalSettings(prev => ({ ...prev, defaultWarningThreshold: parseInt(e.target.value) || 0 }))}
                  min="0"
                  max="100"
                  className="mt-1"
                />
                <p className="text-sm text-gray-500 mt-1">Send warning when budget usage reaches this percentage</p>
              </div>

              <div>
                <Label htmlFor="criticalThreshold">Critical Threshold (%)</Label>
                <Input
                  id="criticalThreshold"
                  type="number"
                  value={globalSettings.defaultCriticalThreshold}
                  onChange={(e) => setGlobalSettings(prev => ({ ...prev, defaultCriticalThreshold: parseInt(e.target.value) || 0 }))}
                  min="0"
                  max="100"
                  className="mt-1"
                />
                <p className="text-sm text-gray-500 mt-1">Send critical alert when budget usage reaches this percentage</p>
              </div>

              <div>
                <Label htmlFor="emergencyThreshold">Emergency Threshold (%)</Label>
                <Input
                  id="emergencyThreshold"
                  type="number"
                  value={globalSettings.defaultEmergencyThreshold}
                  onChange={(e) => setGlobalSettings(prev => ({ ...prev, defaultEmergencyThreshold: parseInt(e.target.value) || 0 }))}
                  min="0"
                  max="100"
                  className="mt-1"
                />
                <p className="text-sm text-gray-500 mt-1">Send emergency alert when budget usage reaches this percentage</p>
              </div>

              <div>
                <Label htmlFor="notificationEmail">Notification Email</Label>
                <Input
                  id="notificationEmail"
                  type="email"
                  value={globalSettings.notificationEmail}
                  onChange={(e) => setGlobalSettings(prev => ({ ...prev, notificationEmail: e.target.value }))}
                  className="mt-1"
                />
                <p className="text-sm text-gray-500 mt-1">Default email for budget notifications</p>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Budget Allocation Settings */}
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center space-x-2">
                <DollarSign className="h-5 w-5" />
                <span>Default Allocation Ratios</span>
              </CardTitle>
              <CardDescription>Set default budget allocation percentages</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <Label htmlFor="premiumRatio">Premium Models (%)</Label>
                <Input
                  id="premiumRatio"
                  type="number"
                  value={globalSettings.defaultAllocationRatio.premium}
                  onChange={(e) => setGlobalSettings(prev => ({ 
                    ...prev, 
                    defaultAllocationRatio: { 
                      ...prev.defaultAllocationRatio, 
                      premium: parseInt(e.target.value) || 0 
                    }
                  }))}
                  min="0"
                  max="100"
                  className="mt-1"
                />
                <p className="text-sm text-gray-500 mt-1">Percentage allocated to premium AI models</p>
              </div>

              <div>
                <Label htmlFor="costOptimizedRatio">Cost-Optimized Models (%)</Label>
                <Input
                  id="costOptimizedRatio"
                  type="number"
                  value={globalSettings.defaultAllocationRatio.costOptimized}
                  onChange={(e) => setGlobalSettings(prev => ({ 
                    ...prev, 
                    defaultAllocationRatio: { 
                      ...prev.defaultAllocationRatio, 
                      costOptimized: parseInt(e.target.value) || 0 
                    }
                  }))}
                  min="0"
                  max="100"
                  className="mt-1"
                />
                <p className="text-sm text-gray-500 mt-1">Percentage allocated to cost-optimized models</p>
              </div>

              <div>
                <Label htmlFor="emergencyRatio">Emergency Fund (%)</Label>
                <Input
                  id="emergencyRatio"
                  type="number"
                  value={globalSettings.defaultAllocationRatio.emergency}
                  onChange={(e) => setGlobalSettings(prev => ({ 
                    ...prev, 
                    defaultAllocationRatio: { 
                      ...prev.defaultAllocationRatio, 
                      emergency: parseInt(e.target.value) || 0 
                    }
                  }))}
                  min="0"
                  max="100"
                  className="mt-1"
                />
                <p className="text-sm text-gray-500 mt-1">Percentage reserved for emergency usage</p>
              </div>

              <Alert>
                <AlertTriangle className="h-4 w-4" />
                <AlertDescription>
                  Total allocation percentages should equal 100%. Current total: {
                    globalSettings.defaultAllocationRatio.premium + 
                    globalSettings.defaultAllocationRatio.costOptimized + 
                    globalSettings.defaultAllocationRatio.emergency
                  }%
                </AlertDescription>
              </Alert>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center space-x-2">
                <Shield className="h-5 w-5" />
                <span>Security & Compliance</span>
              </CardTitle>
              <CardDescription>Budget security and compliance settings</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between p-3 bg-green-50 rounded-lg">
                  <div className="flex items-center space-x-2">
                    <CheckCircle className="h-4 w-4 text-green-600" />
                    <span className="text-sm font-medium">Budget Audit Logging</span>
                  </div>
                  <Badge variant="default">Enabled</Badge>
                </div>

                <div className="flex items-center justify-between p-3 bg-green-50 rounded-lg">
                  <div className="flex items-center space-x-2">
                    <CheckCircle className="h-4 w-4 text-green-600" />
                    <span className="text-sm font-medium">Role-based Access Control</span>
                  </div>
                  <Badge variant="default">Active</Badge>
                </div>

                <div className="flex items-center justify-between p-3 bg-green-50 rounded-lg">
                  <div className="flex items-center space-x-2">
                    <CheckCircle className="h-4 w-4 text-green-600" />
                    <span className="text-sm font-medium">Budget Change Notifications</span>
                  </div>
                  <Badge variant="default">Enabled</Badge>
                </div>

                <div className="flex items-center justify-between p-3 bg-yellow-50 rounded-lg">
                  <div className="flex items-center space-x-2">
                    <AlertTriangle className="h-4 w-4 text-yellow-600" />
                    <span className="text-sm font-medium">Spending Anomaly Detection</span>
                  </div>
                  <Badge variant="secondary">Beta</Badge>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center space-x-2">
                <Users className="h-5 w-5" />
                <span>System Status</span>
              </CardTitle>
              <CardDescription>Current budget system health</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm">Active Budgets</span>
                  <Badge variant="default">{budgetData?.budgets?.filter((b: any) => b.status === 'active').length || 0}</Badge>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-sm">Total Business Units</span>
                  <Badge variant="outline">{new Set(budgetData?.budgets?.map((b: any) => b.businessUnit)).size || 0}</Badge>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-sm">Alert Conditions</span>
                  <Badge variant="destructive">
                    {budgetData?.budgets?.filter((b: any) => {
                      const usage = b.allocations?.total > 0 ? (b.spent?.total / b.allocations?.total) * 100 : 0;
                      return usage > 90;
                    }).length || 0}
                  </Badge>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-sm">System Health</span>
                  <Badge variant="default">
                    <CheckCircle className="h-3 w-3 mr-1" />
                    Healthy
                  </Badge>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Save Actions */}
      <div className="flex items-center justify-between pt-6 border-t">
        <div className="flex items-center space-x-4">
          <Button variant="outline" onClick={onRefresh}>
            <RefreshCw className="h-4 w-4 mr-2" />
            Reset to Defaults
          </Button>
        </div>
        
        <div className="flex items-center space-x-3">
          <p className="text-sm text-gray-500">
            Settings are applied globally to all new budgets
          </p>
          <Button 
            onClick={handleSaveSettings} 
            disabled={isSaving}
            size="lg"
          >
            {isSaving ? (
              <>
                <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
                Saving...
              </>
            ) : (
              <>
                <Save className="h-4 w-4 mr-2" />
                Save Settings
              </>
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}