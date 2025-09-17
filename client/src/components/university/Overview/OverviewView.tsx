import { useState, useEffect } from 'react';
// Using Extension Labs' standard HTML elements with CSS classes
import { cn } from '~/utils';
import { useAuthContext } from '~/hooks';
import {
  Users,
  DollarSign,
  Activity,
  TrendingUp,
  AlertTriangle,
  Zap
} from 'lucide-react';
import { Button } from '~/components/ui/button';
import { Card, CardHeader, CardTitle, CardContent } from '~/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '~/components/ui/select';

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
  const [data, setData] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const { token } = useAuthContext();

  useEffect(() => {
    if (token) {
      fetchOverviewData();
    }
  }, [token]);

  const fetchOverviewData = async (forceRefresh = false) => {
    try {
      setLoading(true);
      setError(null);
      
      if (!token) {
        throw new Error('Authentication token not found. Please login again.');
      }
      
      // Add cache busting and force refresh headers
      const cacheBuster = forceRefresh ? `&_force=${Date.now()}` : `&_t=${Date.now()}`;
      const response = await fetch(`/api/university/admin/dashboard?timeframe=24h${cacheBuster}`, {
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
      <div className="flex h-full items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="text-center max-w-md">
          <AlertTriangle className="mx-auto h-12 w-12 text-red-500 mb-4" />
          <h3 className="text-lg font-semibold text-text-primary mb-2">Failed to load overview data</h3>
          <p className="text-text-secondary mb-4">{error}</p>
          <div className="flex gap-2 justify-center">
            <button 
              onClick={() => fetchOverviewData(false)}
              className="px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90"
            >
              Retry
            </button>
            <button 
              onClick={() => fetchOverviewData(true)}
              className="px-4 py-2 bg-secondary text-secondary-foreground rounded-lg hover:bg-secondary/90"
            >
              Force Refresh
            </button>
          </div>
          <p className="text-xs text-text-secondary mt-2">
            If issues persist, try clearing browser cache or logging out/in
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto p-6">
      <div className="mb-6">
        <h1 className="text-2xl font-semibold text-text-primary">University AI Overview</h1>
        <p className="text-text-secondary">Monitor your AI infrastructure performance</p>
      </div>

      {/* Metrics Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
        <div className="bg-surface-primary border border-border-light rounded-lg">
          <div className="flex flex-row items-center justify-between space-y-0 pb-2 p-4">
            <h3 className="text-sm font-medium text-text-secondary">Total Users</h3>
            <Users className="h-4 w-4 text-text-secondary" />
          </div>
          <div className="px-4 pb-4">
            <div className="text-2xl font-bold text-text-primary">{formatNumber(data.totalUsers)}</div>
            <p className="text-xs text-text-secondary">
              {formatNumber(data.activeUsers)} active today
            </p>
          </div>
        </div>

        <div className="bg-surface-primary border border-border-light rounded-lg">
          <div className="flex flex-row items-center justify-between space-y-0 pb-2 p-4">
            <h3 className="text-sm font-medium text-text-secondary">Total Cost</h3>
            <DollarSign className="h-4 w-4 text-text-secondary" />
          </div>
          <div className="px-4 pb-4">
            <div className="text-2xl font-bold text-text-primary">{formatCurrency(data.totalCost)}</div>
            <p className="text-xs text-text-secondary">
              {data.premiumUsagePercentage.toFixed(1)}% premium usage
            </p>
          </div>
        </div>

        <div className="bg-surface-primary border border-border-light rounded-lg">
          <div className="flex flex-row items-center justify-between space-y-0 pb-2 p-4">
            <h3 className="text-sm font-medium text-text-secondary">Total Requests</h3>
            <Activity className="h-4 w-4 text-text-secondary" />
          </div>
          <div className="px-4 pb-4">
            <div className="text-2xl font-bold text-text-primary">{formatNumber(data.totalRequests)}</div>
            <p className="text-xs text-text-secondary">
              {formatNumber(data.totalTokens)} tokens processed
            </p>
          </div>
        </div>

        <div className="bg-surface-primary border border-border-light rounded-lg">
          <div className="flex flex-row items-center justify-between space-y-0 pb-2 p-4">
            <h3 className="text-sm font-medium text-text-secondary">Performance</h3>
            <Zap className="h-4 w-4 text-text-secondary" />
          </div>
          <div className="px-4 pb-4">
            <div className="text-2xl font-bold text-text-primary">{data.averageLatency.toFixed(0)}ms</div>
            <p className="text-xs text-text-secondary">
              {(data.errorRate * 100).toFixed(2)}% error rate
            </p>
          </div>
        </div>
      </div>

      {/* Status Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-surface-primary border border-border-light rounded-lg">
          <div className="p-4 pb-2">
            <h3 className="text-text-primary font-medium">System Status</h3>
          </div>
          <div className="px-4 pb-4">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-text-secondary">API Health</span>
                <span className="flex items-center gap-2 text-green-600">
                  <div className="h-2 w-2 rounded-full bg-green-600" />
                  Healthy
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-text-secondary">Database</span>
                <span className="flex items-center gap-2 text-green-600">
                  <div className="h-2 w-2 rounded-full bg-green-600" />
                  Connected
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-text-secondary">Error Rate</span>
                <span className={`flex items-center gap-2 ${data.errorRate > 0.05 ? 'text-red-600' : 'text-green-600'}`}>
                  <div className={`h-2 w-2 rounded-full ${data.errorRate > 0.05 ? 'bg-red-600' : 'bg-green-600'}`} />
                  {data.errorRate > 0.05 ? 'High' : 'Normal'}
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="bg-surface-primary border border-border-light rounded-lg">
          <div className="p-4 pb-2">
            <h3 className="text-text-primary font-medium">Quick Actions</h3>
          </div>
          <div className="px-4 pb-4">
            <div className="space-y-3">
              <button className="w-full px-4 py-2 text-left text-text-primary hover:bg-surface-hover rounded-lg transition-colors">
                View User Reports
              </button>
              <button className="w-full px-4 py-2 text-left text-text-primary hover:bg-surface-hover rounded-lg transition-colors">
                Export Usage Data
              </button>
              <button className="w-full px-4 py-2 text-left text-text-primary hover:bg-surface-hover rounded-lg transition-colors">
                Manage Budgets
              </button>
              <button className="w-full px-4 py-2 text-left text-text-primary hover:bg-surface-hover rounded-lg transition-colors">
                System Settings
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}