import React, { useState } from 'react';
import { Plus, Calendar, RefreshCw, Settings } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '~/components/ui/card';
import { Badge } from '~/components/ui/badge';
import { Button } from '~/components/ui/button';
import { useBudgetData, BudgetLoading, BudgetError } from './hooks';

export default function SettingsPage() {
  const { loading, error, budgetData, refetch } = useBudgetData();
  const [selectedBusinessUnits, setSelectedBusinessUnits] = useState<string[]>(['Operations', 'Engineering', 'Marketing', 'Sales']);
  const [newBusinessUnit, setNewBusinessUnit] = useState('');

  if (loading) {
    return <BudgetLoading />;
  }

  if (error) {
    return <BudgetError error={error} onRetry={refetch} />;
  }

  return (
    <div className="space-y-6">
      {/* Global Budget Settings */}
      <Card className="border-0 bg-gradient-to-br from-background to-muted/10 rounded-lg shadow-sm hover:shadow-md transition-all duration-300">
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
      <Card className="border-0 bg-gradient-to-br from-background to-muted/10 rounded-lg shadow-sm hover:shadow-md transition-all duration-300">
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
      <Card className="border-0 bg-gradient-to-br from-background to-muted/10 rounded-lg shadow-sm hover:shadow-md transition-all duration-300">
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
                  className="shadow-sm hover:shadow-md transition-all duration-200"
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
      <Card className="border-0 bg-gradient-to-br from-background to-muted/10 rounded-lg shadow-sm hover:shadow-md transition-all duration-300">
        <CardHeader>
          <CardTitle>Data Management</CardTitle>
          <CardDescription>Backup, restore, and manage budget data</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-3">
              <h4 className="font-medium">Backup & Restore</h4>
              <div className="space-y-2">
                <Button variant="outline" className="w-full justify-start shadow-sm hover:shadow-md transition-all duration-200">
                  <Calendar className="h-4 w-4 mr-2" />
                  Create Backup
                </Button>
                <Button variant="outline" className="w-full justify-start shadow-sm hover:shadow-md transition-all duration-200">
                  <Calendar className="h-4 w-4 mr-2" />
                  Restore from Backup
                </Button>
                <Button variant="outline" className="w-full justify-start shadow-sm hover:shadow-md transition-all duration-200">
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
        <Button variant="outline" className="shadow-sm hover:shadow-md transition-all duration-200">Reset to Defaults</Button>
        <Button className="shadow-sm hover:shadow-md transition-all duration-200">
          <Settings className="h-4 w-4 mr-2" />
          Save Settings
        </Button>
      </div>
    </div>
  );
}
