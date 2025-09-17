import { useState, useEffect, useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { 
  Button, 
  Tabs, 
  TabsList, 
  TabsTrigger, 
  TabsContent,
  Badge,
  useToastContext
} from '@librechat/client';
import { RefreshCw, TrendingUp, AlertCircle, Users, Activity } from 'lucide-react';
import RealTimeStats from './RealTimeStats';
import TopUsers from './TopUsers';
import ModelUsage from './ModelUsage';
import DepartmentUsage from './DepartmentUsage';
import CategoryUsage from './CategoryUsage';
import ErrorAnalysis from './ErrorAnalysis';
import PerformanceMetrics from './PerformanceMetrics';
import { useAPIMonitoringWebSocket } from '~/hooks/useAPIMonitoringWebSocket';

interface Period {
  label: string;
  value: string;
  days: number;
}

const periods: Period[] = [
  { label: 'Last Hour', value: '1h', days: 0.041 },
  { label: 'Last 24 Hours', value: '24h', days: 1 },
  { label: 'Last 7 Days', value: '7d', days: 7 },
  { label: 'Last 30 Days', value: '30d', days: 30 },
];

const APIMonitoringView = () => {
  const [selectedPeriod, setSelectedPeriod] = useState<Period>(periods[1]); // Default to 24 hours
  const [refreshKey, setRefreshKey] = useState(0);
  const [isRefreshing, setIsRefreshing] = useState(false);
  
  const queryClient = useQueryClient();
  const { showToast } = useToastContext();

  // Connect to WebSocket for real-time updates
  const { 
    isConnected, 
    realTimeStats, 
    recentUsage,
    connectionError
  } = useAPIMonitoringWebSocket();

  // Fetch analytics data
  const { data: analyticsData, isLoading, error } = useQuery({
    queryKey: ['api-monitoring-analytics', selectedPeriod.value, refreshKey],
    queryFn: async () => {
      const startDate = new Date(Date.now() - selectedPeriod.days * 24 * 60 * 60 * 1000);
      const endDate = new Date();
      
      const response = await fetch(`/api/university/api-monitoring/analytics?startDate=${startDate.toISOString()}&endDate=${endDate.toISOString()}`);
      
      if (!response.ok) {
        throw new Error('Failed to fetch analytics data');
      }
      
      return response.json();
    },
    refetchInterval: selectedPeriod.value === '1h' ? 30000 : 60000, // More frequent updates for real-time view
    staleTime: selectedPeriod.value === '1h' ? 15000 : 30000,
  });

  // Manual refresh
  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    try {
      await queryClient.invalidateQueries({ queryKey: ['api-monitoring-analytics'] });
      setRefreshKey(prev => prev + 1);
      showToast({
        message: 'Analytics data refreshed successfully',
        status: 'success',
      });
    } catch (error) {
      showToast({
        message: 'Failed to refresh data',
        status: 'error',
      });
    } finally {
      setIsRefreshing(false);
    }
  }, [queryClient, showToast]);

  // Show connection status
  useEffect(() => {
    if (connectionError) {
      showToast({
        message: `WebSocket connection error: ${connectionError}`,
        status: 'warning',
      });
    }
  }, [connectionError, showToast]);

  if (error) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="text-center">
          <AlertCircle className="mx-auto h-12 w-12 text-red-500 mb-4" />
          <h3 className="text-lg font-semibold text-text-primary mb-2">
            Failed to Load API Monitoring Data
          </h3>
          <p className="text-text-secondary mb-4">
            {error instanceof Error ? error.message : 'Unknown error occurred'}
          </p>
          <Button onClick={handleRefresh} variant="outline">
            <RefreshCw className="w-4 h-4 mr-2" />
            Try Again
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col space-y-6 p-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between space-y-4 sm:space-y-0">
        <div>
          <h2 className="text-2xl font-bold text-text-primary">
            API Monitoring Dashboard
          </h2>
          <p className="text-text-secondary">
            Real-time API usage analytics and monitoring
          </p>
        </div>
        
        <div className="flex items-center space-x-3">
          {/* Connection Status */}
          <div className="flex items-center space-x-2">
            <div className={`w-2 h-2 rounded-full ${isConnected ? 'bg-green-500' : 'bg-red-500'}`} />
            <span className="text-sm text-text-secondary">
              {isConnected ? 'Live' : 'Disconnected'}
            </span>
          </div>
          
          {/* Period Selector */}
          <select
            value={selectedPeriod.value}
            onChange={(e) => {
              const period = periods.find(p => p.value === e.target.value);
              if (period) setSelectedPeriod(period);
            }}
            className="px-3 py-2 bg-surface-primary border border-border-light rounded-md text-text-primary text-sm focus:outline-none focus:ring-2 focus:ring-ring-primary"
          >
            {periods.map((period) => (
              <option key={period.value} value={period.value}>
                {period.label}
              </option>
            ))}
          </select>
          
          {/* Refresh Button */}
          <Button
            onClick={handleRefresh}
            disabled={isRefreshing}
            variant="outline"
            size="sm"
          >
            <RefreshCw className={`w-4 h-4 mr-2 ${isRefreshing ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>
      </div>

      {/* Real-time Stats Bar */}
      {realTimeStats && (
        <div className="bg-surface-secondary rounded-lg p-4 border border-border-light">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="text-center">
              <div className="text-2xl font-bold text-text-primary">{realTimeStats.totalRequests || 0}</div>
              <div className="text-sm text-text-secondary">Requests (1h)</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-bold text-text-primary">{Math.round(realTimeStats.avgResponseTime || 0)}ms</div>
              <div className="text-sm text-text-secondary">Avg Response</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-bold text-red-500">{realTimeStats.errorCount || 0}</div>
              <div className="text-sm text-text-secondary">Errors (1h)</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-bold text-green-500">${(realTimeStats.totalCost || 0).toFixed(4)}</div>
              <div className="text-sm text-text-secondary">Cost (1h)</div>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Tabs */}
      <div className="flex-1 min-h-0">
        <Tabs defaultValue="overview" className="h-full flex flex-col">
          <TabsList className="grid w-full grid-cols-6">
            <TabsTrigger value="overview">
              <TrendingUp className="w-4 h-4 mr-2" />
              Overview
            </TabsTrigger>
            <TabsTrigger value="users">
              <Users className="w-4 h-4 mr-2" />
              Top Users
            </TabsTrigger>
            <TabsTrigger value="models">
              <Activity className="w-4 h-4 mr-2" />
              Models
            </TabsTrigger>
            <TabsTrigger value="departments">
              <Users className="w-4 h-4 mr-2" />
              Departments
            </TabsTrigger>
            <TabsTrigger value="errors">
              <AlertCircle className="w-4 h-4 mr-2" />
              Errors
            </TabsTrigger>
            <TabsTrigger value="performance">
              <Activity className="w-4 h-4 mr-2" />
              Performance
            </TabsTrigger>
          </TabsList>

          <TabsContent value="overview" className="flex-1 mt-6 space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 h-full">
              <RealTimeStats 
                period={selectedPeriod} 
                refreshKey={refreshKey} 
                realtimeData={realTimeStats}
                recentUsage={recentUsage}
              />
              <CategoryUsage 
                period={selectedPeriod} 
                refreshKey={refreshKey}
                detailed={false}
              />
            </div>
          </TabsContent>

          <TabsContent value="users" className="flex-1 mt-6">
            <TopUsers 
              period={selectedPeriod} 
              refreshKey={refreshKey}
              detailed={true}
            />
          </TabsContent>

          <TabsContent value="models" className="flex-1 mt-6">
            <ModelUsage 
              period={selectedPeriod} 
              refreshKey={refreshKey}
              detailed={true}
            />
          </TabsContent>

          <TabsContent value="departments" className="flex-1 mt-6">
            <DepartmentUsage 
              period={selectedPeriod} 
              refreshKey={refreshKey}
              detailed={true}
            />
          </TabsContent>

          <TabsContent value="errors" className="flex-1 mt-6">
            <ErrorAnalysis 
              period={selectedPeriod} 
              refreshKey={refreshKey}
            />
          </TabsContent>

          <TabsContent value="performance" className="flex-1 mt-6">
            <PerformanceMetrics 
              period={selectedPeriod} 
              refreshKey={refreshKey}
            />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
};

export default APIMonitoringView;