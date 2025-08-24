import { useState, useEffect } from 'react';
import { 
  TrendingUp, 
  TrendingDown, 
  Users, 
  Clock, 
  DollarSign, 
  BarChart3,
  Calendar,
  Download,
  Filter
} from 'lucide-react';
import { cn } from '~/utils';

interface AnalyticsData {
  usageMetrics: {
    totalRequests: number;
    totalUsers: number;
    averageSessionTime: number;
    peakHours: string[];
  };
  costAnalysis: {
    totalSpend: number;
    averageCostPerRequest: number;
    monthlyTrend: number;
    topSpendingDepartments: { name: string; amount: number; }[];
  };
  performanceMetrics: {
    averageLatency: number;
    successRate: number;
    errorRate: number;
    uptime: number;
  };
  timeSeriesData: {
    date: string;
    requests: number;
    users: number;
    cost: number;
  }[];
}

export default function AnalyticsView() {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedPeriod, setSelectedPeriod] = useState('7d');

  useEffect(() => {
    fetchAnalyticsData();
  }, [selectedPeriod]);

  const fetchAnalyticsData = async () => {
    try {
      setLoading(true);
      
      const token = localStorage.getItem('token');
      if (!token) {
        throw new Error('Authentication token not found');
      }
      
      const response = await fetch(`/api/university/admin/analytics?period=${selectedPeriod}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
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
      
      const result = await response.json();
      
      if (result.success && result.data?.analytics) {
        setData(result.data.analytics);
      } else {
        throw new Error(result.message || 'Failed to fetch analytics data');
      }
    } catch (error) {
      console.error('Failed to fetch analytics:', error);
      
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
      maximumFractionDigits: 2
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

  if (!data) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="text-center">
          <BarChart3 className="mx-auto h-12 w-12 text-text-secondary mb-4" />
          <p className="text-text-primary">Failed to load analytics data</p>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto p-6">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-text-primary">Analytics Dashboard</h1>
          <p className="text-text-secondary">Comprehensive usage and performance insights</p>
        </div>
        
        <div className="flex items-center gap-3">
          <select 
            value={selectedPeriod}
            onChange={(e) => setSelectedPeriod(e.target.value)}
            className="rounded-lg border border-border-light bg-surface-primary px-3 py-2 text-text-primary focus:border-primary focus:outline-none"
          >
            <option value="1d">Last 24 Hours</option>
            <option value="7d">Last 7 Days</option>
            <option value="30d">Last 30 Days</option>
            <option value="90d">Last 90 Days</option>
          </select>
          
          <button className="flex items-center gap-2 rounded-lg border border-border-light bg-surface-primary px-4 py-2 text-text-primary hover:bg-surface-hover">
            <Filter className="h-4 w-4" />
            Filter
          </button>
          
          <button className="flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-primary-foreground hover:bg-primary/90">
            <Download className="h-4 w-4" />
            Export
          </button>
        </div>
      </div>

      {/* Key Metrics */}
      <div className="mb-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <div className="bg-surface-primary border border-border-light rounded-lg p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-medium text-text-secondary">Total Requests</h3>
            <BarChart3 className="h-4 w-4 text-text-secondary" />
          </div>
          <div className="text-2xl font-bold text-text-primary">{formatNumber(data.usageMetrics.totalRequests)}</div>
          <div className="flex items-center mt-2">
            <TrendingUp className="h-3 w-3 text-green-500 mr-1" />
            <span className="text-xs text-green-500">+12.5% from last period</span>
          </div>
        </div>

        <div className="bg-surface-primary border border-border-light rounded-lg p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-medium text-text-secondary">Active Users</h3>
            <Users className="h-4 w-4 text-text-secondary" />
          </div>
          <div className="text-2xl font-bold text-text-primary">{formatNumber(data.usageMetrics.totalUsers)}</div>
          <div className="flex items-center mt-2">
            <TrendingUp className="h-3 w-3 text-green-500 mr-1" />
            <span className="text-xs text-green-500">+8.2% from last period</span>
          </div>
        </div>

        <div className="bg-surface-primary border border-border-light rounded-lg p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-medium text-text-secondary">Total Spend</h3>
            <DollarSign className="h-4 w-4 text-text-secondary" />
          </div>
          <div className="text-2xl font-bold text-text-primary">{formatCurrency(data.costAnalysis.totalSpend)}</div>
          <div className="flex items-center mt-2">
            <TrendingUp className="h-3 w-3 text-red-500 mr-1" />
            <span className="text-xs text-red-500">+{data.costAnalysis.monthlyTrend}% from last month</span>
          </div>
        </div>

        <div className="bg-surface-primary border border-border-light rounded-lg p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-medium text-text-secondary">Avg Session Time</h3>
            <Clock className="h-4 w-4 text-text-secondary" />
          </div>
          <div className="text-2xl font-bold text-text-primary">{data.usageMetrics.averageSessionTime}min</div>
          <div className="flex items-center mt-2">
            <TrendingDown className="h-3 w-3 text-red-500 mr-1" />
            <span className="text-xs text-red-500">-2.1% from last period</span>
          </div>
        </div>
      </div>

      {/* Charts Section */}
      <div className="mb-8 grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Usage Trends Chart Placeholder */}
        <div className="bg-surface-primary border border-border-light rounded-lg p-6">
          <h3 className="text-lg font-medium text-text-primary mb-4">Usage Trends</h3>
          <div className="h-64 flex items-center justify-center bg-surface-hover rounded-lg">
            <div className="text-center">
              <BarChart3 className="mx-auto h-12 w-12 text-text-secondary mb-2" />
              <p className="text-text-secondary">Chart placeholder - Usage over time</p>
              <p className="text-xs text-text-secondary mt-2">Integration with charting library needed</p>
            </div>
          </div>
        </div>

        {/* Cost Analysis Chart Placeholder */}
        <div className="bg-surface-primary border border-border-light rounded-lg p-6">
          <h3 className="text-lg font-medium text-text-primary mb-4">Cost Breakdown</h3>
          <div className="h-64 flex items-center justify-center bg-surface-hover rounded-lg">
            <div className="text-center">
              <DollarSign className="mx-auto h-12 w-12 text-text-secondary mb-2" />
              <p className="text-text-secondary">Chart placeholder - Cost by department</p>
              <p className="text-xs text-text-secondary mt-2">Pie chart showing spend distribution</p>
            </div>
          </div>
        </div>
      </div>

      {/* Performance Metrics & Top Departments */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Performance Metrics */}
        <div className="bg-surface-primary border border-border-light rounded-lg p-6">
          <h3 className="text-lg font-medium text-text-primary mb-4">Performance Metrics</h3>
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-text-secondary">Average Latency</span>
              <span className="text-text-primary font-medium">{data.performanceMetrics.averageLatency}ms</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-text-secondary">Success Rate</span>
              <span className="text-green-600 font-medium">{data.performanceMetrics.successRate}%</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-text-secondary">Error Rate</span>
              <span className="text-red-600 font-medium">{data.performanceMetrics.errorRate}%</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-text-secondary">System Uptime</span>
              <span className="text-green-600 font-medium">{data.performanceMetrics.uptime}%</span>
            </div>
          </div>
        </div>

        {/* Top Spending Departments */}
        <div className="bg-surface-primary border border-border-light rounded-lg p-6">
          <h3 className="text-lg font-medium text-text-primary mb-4">Top Spending Departments</h3>
          <div className="space-y-3">
            {data.costAnalysis.topSpendingDepartments.map((dept, index) => (
              <div key={dept.name} className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary text-sm font-medium">
                    {index + 1}
                  </div>
                  <span className="text-text-primary">{dept.name}</span>
                </div>
                <span className="text-text-primary font-medium">{formatCurrency(dept.amount)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}