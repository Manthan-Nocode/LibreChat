import { useState, useEffect } from 'react';
import { cn } from '~/utils';
import { useAuthContext, useLocalize } from '~/hooks';
import { Card, CardContent, CardHeader, CardTitle, Button, Badge, Skeleton, Alert, AlertTitle, AlertDescription } from '~/components/ui';
import { 
  Users, 
  DollarSign, 
  Activity, 
  TrendingUp,
  AlertTriangle,
  Zap,
  RefreshCw
} from 'lucide-react';

interface OverviewData {
  totalUsers: number;
  activeUsers: number;
  totalRequests: number;
  totalCost: number;
  totalTokens: number;
  averageLatency: number;
  errorRate: number;
  premiumUsagePercentage: number;
}

export default function OverviewView() {
  const localize = useLocalize();
  const [data, setData] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedPeriod, setSelectedPeriod] = useState('24h');
  const { token } = useAuthContext();
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  const fetchOverviewData = async (forceRefresh = false) => {
    try {
      setLoading(true);
      setError(null);
      
      if (!token) {
        throw new Error('Authentication token not found. Please login again.');
      }
      
      // Add cache busting and force refresh headers
      const cacheBuster = forceRefresh ? `&_force=${Date.now()}` : `&_t=${Date.now()}`;
      const response = await fetch(`/api/enterprise/admin/dashboard?timeframe=${selectedPeriod}${cacheBuster}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Cache-Control': 'no-cache, no-store, must-revalidate',
          'Pragma': 'no-cache',
          'Expires': '0'
        }
      });
      
      if (!response.ok) {
        if (response.status === 401) {
          throw new Error('Unauthorized access. Admin privileges required.');
        } else if (response.status === 403) {
          throw new Error('Forbidden. Insufficient permissions.');
        } else {
          throw new Error(`Server error: ${response.status}`);
        }
      }
      
      let result;
      try {
        result = await response.json();
      } catch (parseError) {
        const responseText = await response.text();
        console.error('JSON parse error. Response was:', responseText.substring(0, 200));
        throw new Error('Server returned invalid response. Expected JSON but got HTML.');
      }
      
      if (result.success && result.data?.overview) {
        console.log(`Overview data loaded for period: ${selectedPeriod}`, result.data.overview);
        setData(result.data.overview);
      } else {
        throw new Error(result.message || 'Failed to fetch dashboard data');
      }
    } catch (err) {
      console.error('Error fetching overview data:', err);
      setError(err instanceof Error ? err.message : 'Failed to load dashboard data');
      
      // No fallback data - use real database data only
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (token) {
      fetchOverviewData();
    }
  }, [token, selectedPeriod, refreshTrigger]);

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
      <div className="h-full overflow-y-auto p-6">
        <div className="mb-6">
          <Skeleton className="h-8 w-64 mb-2" />
          <Skeleton className="h-4 w-96" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          {[...Array(4)].map((_, i) => (
            <Card key={i} className="p-6">
              <div className="flex items-center justify-between mb-4">
                <Skeleton className="h-4 w-20" />
                <Skeleton className="h-4 w-4" />
              </div>
              <Skeleton className="h-8 w-16 mb-2" />
              <Skeleton className="h-3 w-24" />
            </Card>
          ))}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <Card className="p-6">
            <Skeleton className="h-6 w-32 mb-4" />
            <div className="space-y-3">
              {[...Array(3)].map((_, i) => (
                <div key={i} className="flex justify-between">
                  <Skeleton className="h-4 w-20" />
                  <Skeleton className="h-4 w-16" />
                </div>
              ))}
            </div>
          </Card>
          <Card className="p-6">
            <Skeleton className="h-6 w-32 mb-4" />
            <div className="space-y-3">
              {[...Array(4)].map((_, i) => (
                <Skeleton key={i} className="h-9 w-full" />
              ))}
            </div>
          </Card>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="flex h-full items-center justify-center p-6">
        <Alert variant="destructive" className="max-w-md">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>Failed to load overview data</AlertTitle>
          <AlertDescription className="mt-2">
            {error}
          </AlertDescription>
          <div className="flex gap-2 justify-center mt-4">
            <Button 
              onClick={() => fetchOverviewData(false)}
              variant="outline"
              size="sm"
            >
              <RefreshCw className="h-4 w-4 mr-2" />
              Retry
            </Button>
            <Button 
              onClick={() => fetchOverviewData(true)}
              variant="outline"
              size="sm"
            >
              Force Refresh
            </Button>
          </div>
          <p className="text-xs text-muted-foreground mt-2">
            If issues persist, try clearing browser cache or logging out/in
          </p>
        </Alert>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-background to-muted/20 p-6">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-text-primary">Company Overview</h1>
          <p className="text-text-secondary">{localize('com_ui_monitor_infrastructure')}</p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={selectedPeriod}
            onChange={(e) => setSelectedPeriod(e.target.value)}
            className="px-3 py-1.5 text-sm font-medium rounded-md bg-surface-primary border border-border-light text-text-primary hover:bg-surface-hover focus:outline-none focus:ring-2 focus:ring-primary"
          >
            <option value="24h">{localize('com_ui_last_24h')}</option>
            <option value="7d">{localize('com_ui_last_7_days')}</option>
            <option value="30d">{localize('com_ui_last_30_days')}</option>
            <option value="all">{localize('com_ui_all_time')}</option>
          </select>
          <Button onClick={() => { fetchOverviewData(true); setRefreshTrigger(prev => prev + 1); }} variant="outline" size="sm">
            <RefreshCw className="h-4 w-4 mr-2" />
            {localize('com_ui_refresh')}
          </Button>
        </div>
      </div>

      {/* Metrics Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
        <Card className="relative overflow-hidden border-0 bg-gradient-to-br from-blue-50/80 to-blue-100/40 dark:from-blue-900/30 dark:to-blue-800/20 shadow-sm hover:shadow-lg hover:scale-[1.02] transition-all duration-300 group">
          <div className="absolute inset-0 bg-gradient-to-br from-blue-500/5 to-transparent" />
          <CardHeader className="relative flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">{localize('com_ui_total_users')}</CardTitle>
            <div className="p-2 rounded-lg bg-blue-500/10 group-hover:scale-110 transition-all duration-300">
              <Users className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            </div>
          </CardHeader>
          <CardContent className="relative">
            <div className="text-2xl font-bold">{formatNumber(data.totalUsers)}</div>
            <div className="text-xs text-muted-foreground">
              <Badge variant="success" className="mr-1">
                {formatNumber(data.activeUsers)}
              </Badge>
              {localize('com_ui_active_today')}
            </div>
          </CardContent>
        </Card>

        <Card className="relative overflow-hidden border-0 bg-gradient-to-br from-yellow-50/80 to-yellow-100/40 dark:from-yellow-900/30 dark:to-yellow-800/20 shadow-sm hover:shadow-lg hover:scale-[1.02] transition-all duration-300 group">
          <div className="absolute inset-0 bg-gradient-to-br from-yellow-500/5 to-transparent" />
          <CardHeader className="relative flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">{localize('com_ui_total_tokens')}</CardTitle>
            <div className="p-2 rounded-lg bg-yellow-500/10 group-hover:scale-110 transition-all duration-300">
              <Zap className="h-4 w-4 text-yellow-600 dark:text-yellow-400" />
            </div>
          </CardHeader>
          <CardContent className="relative">
            <div className="text-2xl font-bold">{formatNumber(data.totalTokens)}</div>
            <div className="text-xs text-muted-foreground">
              <Badge variant="success" className="mr-1">
                {data.premiumUsagePercentage.toFixed(1)}%
              </Badge>
              {localize('com_ui_advanced_models')}
            </div>
          </CardContent>
        </Card>

        <Card className="relative overflow-hidden border-0 bg-gradient-to-br from-green-50/80 to-green-100/40 dark:from-green-900/30 dark:to-green-800/20 shadow-sm hover:shadow-lg hover:scale-[1.02] transition-all duration-300 group">
          <div className="absolute inset-0 bg-gradient-to-br from-green-500/5 to-transparent" />
          <CardHeader className="relative flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">{localize('com_ui_total_requests')}</CardTitle>
            <div className="p-2 rounded-lg bg-green-500/10 group-hover:scale-110 transition-all duration-300">
              <Activity className="h-4 w-4 text-green-600 dark:text-green-400" />
            </div>
          </CardHeader>
          <CardContent className="relative">
            <div className="text-2xl font-bold">{formatNumber(data.totalRequests)}</div>
            <div className="text-xs text-muted-foreground">
              <Badge variant="default" className="mr-1">
                {formatNumber(data.totalTokens)}
              </Badge>
              {localize('com_ui_tokens_processed')}
            </div>
          </CardContent>
        </Card>

        <Card className="relative overflow-hidden border-0 bg-gradient-to-br from-purple-50/80 to-purple-100/40 dark:from-purple-900/30 dark:to-purple-800/20 shadow-sm hover:shadow-lg hover:scale-[1.02] transition-all duration-300 group">
          <div className="absolute inset-0 bg-gradient-to-br from-purple-500/5 to-transparent" />
          <CardHeader className="relative flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">{localize('com_ui_performance')}</CardTitle>
            <div className="p-2 rounded-lg bg-purple-500/10 group-hover:scale-110 transition-all duration-300">
              <Zap className="h-4 w-4 text-purple-600 dark:text-purple-400" />
            </div>
          </CardHeader>
          <CardContent className="relative">
            <div className="text-2xl font-bold">{data.averageLatency.toFixed(0)}ms</div>
            <div className="text-xs text-muted-foreground">
              <Badge
                variant={data.errorRate > 0.05 ? "destructive" : "success"}
                className="mr-1"
              >
                {(data.errorRate * 100).toFixed(2)}%
              </Badge>
              {localize('com_ui_error_rate')}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Status Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card className="border-0 bg-gradient-to-br from-background to-muted/10 shadow-sm hover:shadow-md transition-all duration-300">
          <CardHeader>
            <CardTitle className="text-lg">{localize('com_ui_system_status')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">{localize('com_ui_api_health')}</span>
              <Badge variant="success">
                <span className="h-2 w-2 rounded-full bg-green-600 mr-2 inline-block" />
                {localize('com_ui_healthy')}
              </Badge>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">{localize('com_ui_database')}</span>
              <Badge variant="success">
                <span className="h-2 w-2 rounded-full bg-green-600 mr-2 inline-block" />
                {localize('com_ui_connected')}
              </Badge>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">{localize('com_ui_error_rate')}</span>
              <Badge variant={data.errorRate > 0.05 ? "destructive" : "success"}>
                <span className={`h-2 w-2 rounded-full mr-2 inline-block ${data.errorRate > 0.05 ? 'bg-red-600' : 'bg-green-600'}`} />
                {data.errorRate > 0.05 ? localize('com_ui_high') : localize('com_ui_normal')}
              </Badge>
            </div>
          </CardContent>
        </Card>

        <Card className="border-0 bg-gradient-to-br from-background to-muted/10 shadow-sm hover:shadow-md transition-all duration-300">
          <CardHeader>
            <CardTitle className="text-lg">{localize('com_ui_quick_actions')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <Button variant="outline" className="w-full justify-start shadow-sm hover:shadow-md transition-all duration-200">
              <TrendingUp className="h-4 w-4 mr-2" />
              {localize('com_ui_view_user_reports')}
            </Button>
            <Button variant="outline" className="w-full justify-start shadow-sm hover:shadow-md transition-all duration-200">
              <Activity className="h-4 w-4 mr-2" />
              {localize('com_ui_export_usage_data')}
            </Button>
            <Button variant="outline" className="w-full justify-start shadow-sm hover:shadow-md transition-all duration-200">
              <DollarSign className="h-4 w-4 mr-2" />
              {localize('com_ui_manage_budgets')}
            </Button>
            <Button variant="outline" className="w-full justify-start shadow-sm hover:shadow-md transition-all duration-200">
              <Zap className="h-4 w-4 mr-2" />
              {localize('com_ui_system_settings')}
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}