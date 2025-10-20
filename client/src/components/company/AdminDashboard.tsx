import React, { useState, useEffect } from 'react';
// Using Extension Labs' standard HTML elements with CSS classes
import { cn } from '~/utils';
import { useLocalize } from '~/hooks';
import UserManagement from './UserManagement';
import UserDetail from './UserDetail';
import { 
  Card, 
  CardHeader, 
  CardFooter, 
  CardTitle, 
  CardDescription, 
  CardContent,
  Button,
  Badge,
  Alert,
  AlertTitle,
  AlertDescription
} from '~/components/ui';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@librechat/client';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@librechat/client';
// Using simple visualizations compatible with Extension Labs
import { 
  Users, 
  DollarSign, 
  Activity, 
  TrendingUp, 
  AlertTriangle,
  Clock,
  Zap,
  Brain
} from 'lucide-react';

// Types
interface DashboardData {
  overview: {
    totalUsers: number;
    activeUsers: number;
    totalRequests: number;
    totalCost: number;
    totalTokens: number;
    averageLatency: number;
    errorRate: number;
    premiumUsagePercentage: number;
  };
  businessUnitUsage: Array<{
    _id: { date: string; model: string; businessUnit: string; userRole: string };
    totalCost: number;
    totalTokens: number;
    requestCount: number;
  }>;
  departmentUsage?: Array<{
    _id: { date: string; model: string; department: string; userRole: string };
    totalCost: number;
    totalTokens: number;
    requestCount: number;
  }>;
  modelUsage: Array<{
    _id: string;
    usage: number;
    totalCost: number;
    totalTokens: number;
  }>;
  budgetSummary: Array<{
    _id: string;
    totalAllocated: number;
    totalSpent: number;
    totalRemaining: number;
    budgetCount: number;
    avgUsagePercent: number;
  }>;
}

const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#8884D8'];

const AdminDashboard: React.FC = () => {
  const localize = useLocalize();
  const [dashboardData, setDashboardData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [timeframe, setTimeframe] = useState('24h');
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState('overview');
  const [selectedUser, setSelectedUser] = useState<any>(null);

  useEffect(() => {
    fetchDashboardData();
  }, [timeframe]);

  const fetchDashboardData = async () => {
    try {
      setLoading(true);
      const response = await fetch(`/api/enterprise/admin/dashboard?timeframe=${timeframe}`, {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`
        }
      });
      
      if (!response.ok) {
        throw new Error('Failed to fetch dashboard data');
      }
      
      const result = await response.json();
      setDashboardData(result.data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error');
      console.error('Dashboard error:', err);
    } finally {
      setLoading(false);
    }
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 2,
      maximumFractionDigits: 4
    }).format(amount);
  };

  const formatNumber = (num: number) => {
    return new Intl.NumberFormat('en-US').format(num);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-32 w-32 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <AlertTriangle className="h-12 w-12 text-red-500 mx-auto mb-4" />
          <h3 className="text-lg font-semibold text-red-700 mb-2">Error Loading Dashboard</h3>
          <p className="text-red-600 mb-4">{error}</p>
          <Button onClick={fetchDashboardData} variant="outline">
            Retry
          </Button>
        </div>
      </div>
    );
  }

  if (!dashboardData) {
    return <div>No data available</div>;
  }

  const { overview, businessUnitUsage, departmentUsage, modelUsage, budgetSummary } = dashboardData;
  // Use businessUnitUsage with backward compatibility fallback
  const unitUsage = businessUnitUsage || departmentUsage || [];

  return (
    <div className="container mx-auto p-6 space-y-6">
      {/* Header */}
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold">{localize('com_ui_enterprise_dashboard')}</h1>
          <p className="text-gray-600">{localize('com_ui_dashboard_subtitle')}</p>
        </div>
        
        <div className="flex items-center space-x-4">
          <Select value={timeframe} onValueChange={setTimeframe}>
            <SelectTrigger className="w-32">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="1h">{localize('com_ui_last_hour')}</SelectItem>
              <SelectItem value="24h">{localize('com_ui_last_24h')}</SelectItem>
              <SelectItem value="7d">{localize('com_ui_last_7_days')}</SelectItem>
              <SelectItem value="30d">{localize('com_ui_last_30_days')}</SelectItem>
            </SelectContent>
          </Select>
          
          <Button onClick={fetchDashboardData} variant="outline" size="sm">
            <Activity className="h-4 w-4 mr-2" />
            {localize('com_ui_refresh')}
          </Button>
        </div>
      </div>

      {/* Overview Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">{localize('com_ui_total_users')}</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatNumber(overview.totalUsers)}</div>
            <p className="text-xs text-muted-foreground">
              {formatNumber(overview.activeUsers)} {localize('com_ui_active_users').toLowerCase()}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">{localize('com_ui_total_cost')}</CardTitle>
            <DollarSign className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatCurrency(overview.totalCost)}</div>
            <p className="text-xs text-muted-foreground">
              {overview.premiumUsagePercentage.toFixed(1)}% {localize('com_ui_premium_usage')}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">{localize('com_ui_total_requests')}</CardTitle>
            <Brain className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatNumber(overview.totalRequests)}</div>
            <p className="text-xs text-muted-foreground">
              {formatNumber(overview.totalTokens)} {localize('com_ui_tokens_processed')}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">{localize('com_ui_performance')}</CardTitle>
            <Zap className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{overview.averageLatency.toFixed(0)}ms</div>
            <p className="text-xs text-muted-foreground">
              {(overview.errorRate * 100).toFixed(2)}% {localize('com_ui_error_rate')}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Main Content Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList>
          <TabsTrigger value="overview">{localize('com_ui_overview')}</TabsTrigger>
          <TabsTrigger value="users">{localize('com_ui_users')}</TabsTrigger>
          <TabsTrigger value="analytics">{localize('com_ui_analytics')}</TabsTrigger>
          <TabsTrigger value="models">{localize('com_ui_models')}</TabsTrigger>
          <TabsTrigger value="businessUnits">{localize('com_ui_business_units')}</TabsTrigger>
          <TabsTrigger value="budget">{localize('com_ui_budget')}</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Model Usage Chart */}
            <Card>
              <CardHeader>
                <CardTitle>{localize('com_ui_model_usage_distribution')}</CardTitle>
              </CardHeader>
              <CardContent>
                <div width="100%" height={300}>
                  <div>
                    <div
                      data={modelUsage}
                      cx="50%"
                      cy="50%"
                      labelLine={false}
                      label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                      outerRadius={80}
                      fill="#8884d8"
                      dataKey="usage"
                      nameKey="_id"
                    >
                      {modelUsage.map((entry, index) => (
                        <div key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </div>
                    <div formatter={(value, name) => [formatNumber(value as number), name]} />
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Cost Breakdown */}
            <Card>
              <CardHeader>
                <CardTitle>Cost by Model</CardTitle>
              </CardHeader>
              <CardContent>
                <div width="100%" height={300}>
                  <div data={modelUsage}>
                    <div strokeDasharray="3 3" />
                    <div dataKey="_id" />
                    <div tickFormatter={(value) => `$${value}`} />
                    <div formatter={(value) => [formatCurrency(value as number), 'Cost']} />
                    <div dataKey="totalCost" fill="#8884d8" />
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="users" className="space-y-4">
          {selectedUser ? (
            <UserDetail 
              userId={selectedUser._id} 
              onClose={() => setSelectedUser(null)} 
            />
          ) : (
            <UserManagement 
              onUserSelect={(user) => setSelectedUser(user)} 
            />
          )}
        </TabsContent>

        <TabsContent value="analytics" className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Model Usage Chart */}
            <Card>
              <CardHeader>
                <CardTitle>{localize('com_ui_model_usage_distribution')}</CardTitle>
              </CardHeader>
              <CardContent>
                <div width="100%" height={300}>
                  <div>
                    <div
                      data={modelUsage}
                      cx="50%"
                      cy="50%"
                      labelLine={false}
                      label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                      outerRadius={80}
                      fill="#8884d8"
                      dataKey="usage"
                      nameKey="_id"
                    >
                      {modelUsage.map((entry, index) => (
                        <div key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </div>
                    <div formatter={(value, name) => [formatNumber(value as number), name]} />
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Cost Breakdown */}
            <Card>
              <CardHeader>
                <CardTitle>{localize('com_ui_cost_by_model')}</CardTitle>
              </CardHeader>
              <CardContent>
                <div width="100%" height={300}>
                  <div data={modelUsage}>
                    <div strokeDasharray="3 3" />
                    <div dataKey="_id" />
                    <div tickFormatter={(value) => `$${value}`} />
                    <div formatter={(value) => [formatCurrency(value as number), 'Cost']} />
                    <div dataKey="totalCost" fill="#8884d8" />
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="models" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>{localize('com_ui_model_performance_metrics')}</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {modelUsage.map((model, index) => (
                  <div key={model._id} className="flex items-center justify-between p-4 border rounded-lg">
                    <div className="flex items-center space-x-4">
                      <div 
                        className="w-4 h-4 rounded-full" 
                        style={{ backgroundColor: COLORS[index % COLORS.length] }}
                      />
                      <div>
                        <h3 className="font-semibold">{model._id}</h3>
                        <p className="text-sm text-gray-600">
                          {formatNumber(model.usage)} requests
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-semibold">{formatCurrency(model.totalCost)}</div>
                      <div className="text-sm text-gray-600">
                        {formatNumber(model.totalTokens)} tokens
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="businessUnits" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>{localize('com_ui_business_unit_usage_summary')}</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {budgetSummary.map((dept) => (
                  <div key={dept._id} className="p-4 border rounded-lg">
                    <div className="flex justify-between items-center mb-2">
                      <h3 className="font-semibold">{dept._id}</h3>
                      <Badge 
                        variant={dept.avgUsagePercent > 90 ? 'destructive' : 
                                dept.avgUsagePercent > 75 ? 'default' : 'secondary'}
                      >
                        {dept.avgUsagePercent.toFixed(1)}% used
                      </Badge>
                    </div>
                    <div className="grid grid-cols-3 gap-4 text-sm">
                      <div>
                        <span className="text-gray-600">{localize('com_ui_allocated')}:</span>
                        <div className="font-medium">{formatCurrency(dept.totalAllocated)}</div>
                      </div>
                      <div>
                        <span className="text-gray-600">{localize('com_ui_spent')}:</span>
                        <div className="font-medium">{formatCurrency(dept.totalSpent)}</div>
                      </div>
                      <div>
                        <span className="text-gray-600">{localize('com_ui_remaining')}:</span>
                        <div className="font-medium">{formatCurrency(dept.totalRemaining)}</div>
                      </div>
                    </div>
                    <div className="mt-2 bg-gray-200 rounded-full h-2">
                      <div 
                        className="bg-blue-600 h-2 rounded-full" 
                        style={{ width: `${Math.min(dept.avgUsagePercent, 100)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="budget" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>{localize('com_ui_budget_overview')}</CardTitle>
            </CardHeader>
            <CardContent>
              <div width="100%" height={400}>
                <div data={budgetSummary}>
                  <div strokeDasharray="3 3" />
                  <div dataKey="_id" />
                  <div tickFormatter={(value) => `$${value}`} />
                  <div formatter={(value) => [formatCurrency(value as number)]} />
                  <div />
                  <div dataKey="totalAllocated" fill="#8884d8" name="Allocated" />
                  <div dataKey="totalSpent" fill="#82ca9d" name="Spent" />
                  <div dataKey="totalRemaining" fill="#ffc658" name="Remaining" />
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default AdminDashboard;