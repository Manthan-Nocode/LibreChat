import { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Badge } from '@librechat/client';
import { Activity, AlertTriangle, Clock, DollarSign, TrendingUp, TrendingDown } from 'lucide-react';

interface Period {
  label: string;
  value: string;
  days: number;
}

interface RealTimeStatsProps {
  period: Period;
  refreshKey: number;
  realtimeData?: any;
  recentUsage?: any[];
}

interface StatCard {
  title: string;
  value: string | number;
  change?: number;
  changeType?: 'positive' | 'negative' | 'neutral';
  icon: React.ComponentType<{ className?: string }>;
  color: string;
}

const RealTimeStats: React.FC<RealTimeStatsProps> = ({ 
  period, 
  refreshKey, 
  realtimeData,
  recentUsage = []
}) => {
  const [previousStats, setPreviousStats] = useState<any>(null);

  // Fetch current period stats
  const { data: currentStats, isLoading } = useQuery({
    queryKey: ['api-real-time-stats', period.value, refreshKey],
    queryFn: async () => {
      const response = await fetch('/api/university/api-monitoring/real-time');
      if (!response.ok) {
        throw new Error('Failed to fetch real-time stats');
      }
      return response.json();
    },
    refetchInterval: 10000, // Update every 10 seconds
    staleTime: 5000,
  });

  // Calculate change percentages
  const calculateChange = (current: number, previous: number): number => {
    if (!previous || previous === 0) return 0;
    return ((current - previous) / previous) * 100;
  };

  // Update previous stats for comparison
  useEffect(() => {
    if (currentStats?.data && !previousStats) {
      setPreviousStats(currentStats.data);
    } else if (currentStats?.data && previousStats) {
      // Update previous stats periodically
      const timer = setTimeout(() => {
        setPreviousStats(currentStats.data);
      }, 30000); // Update comparison base every 30 seconds
      
      return () => clearTimeout(timer);
    }
  }, [currentStats, previousStats]);

  // Use realtime data if available, otherwise use fetched stats
  const stats = realtimeData || currentStats?.data || {};
  
  const statCards: StatCard[] = [
    {
      title: 'Total Requests',
      value: stats.totalRequests || 0,
      change: previousStats ? calculateChange(stats.totalRequests || 0, previousStats.totalRequests || 0) : 0,
      changeType: 'positive',
      icon: Activity,
      color: 'text-blue-500'
    },
    {
      title: 'Average Response Time',
      value: `${Math.round(stats.avgResponseTime || 0)}ms`,
      change: previousStats ? calculateChange(stats.avgResponseTime || 0, previousStats.avgResponseTime || 0) : 0,
      changeType: 'negative', // Lower is better for response time
      icon: Clock,
      color: 'text-green-500'
    },
    {
      title: 'Error Count',
      value: stats.errorCount || 0,
      change: previousStats ? calculateChange(stats.errorCount || 0, previousStats.errorCount || 0) : 0,
      changeType: 'negative', // Lower is better for errors
      icon: AlertTriangle,
      color: 'text-red-500'
    },
    {
      title: 'Total Cost',
      value: `$${(stats.totalCost || 0).toFixed(4)}`,
      change: previousStats ? calculateChange(stats.totalCost || 0, previousStats.totalCost || 0) : 0,
      changeType: 'negative', // Lower is better for cost
      icon: DollarSign,
      color: 'text-yellow-500'
    }
  ];

  const getChangeIcon = (changeType: string, change: number) => {
    if (change === 0) return null;
    
    const isPositiveChange = changeType === 'positive' ? change > 0 : change < 0;
    return isPositiveChange ? 
      <TrendingUp className="w-3 h-3 text-green-500" /> : 
      <TrendingDown className="w-3 h-3 text-red-500" />;
  };

  const getChangeColor = (changeType: string, change: number) => {
    if (change === 0) return 'text-text-secondary';
    
    const isPositiveChange = changeType === 'positive' ? change > 0 : change < 0;
    return isPositiveChange ? 'text-green-500' : 'text-red-500';
  };

  if (isLoading && !realtimeData) {
    return (
      <div className="bg-surface-secondary rounded-lg p-6 border border-border-light">
        <div className="animate-pulse space-y-4">
          <div className="h-6 bg-surface-primary rounded w-1/3"></div>
          <div className="grid grid-cols-2 gap-4">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="space-y-2">
                <div className="h-4 bg-surface-primary rounded w-2/3"></div>
                <div className="h-8 bg-surface-primary rounded w-1/2"></div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-surface-secondary rounded-lg p-6 border border-border-light">
      <div className="flex items-center justify-between mb-6">
        <h3 className="text-lg font-semibold text-text-primary">
          Real-time Statistics
        </h3>
        <div className="flex items-center space-x-2">
          {realtimeData && (
            <Badge variant="secondary" className="bg-green-100 text-green-800">
              <div className="w-2 h-2 bg-green-500 rounded-full mr-2 animate-pulse"></div>
              Live
            </Badge>
          )}
          <span className="text-xs text-text-secondary">
            Last {period.label.toLowerCase()}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 mb-6">
        {statCards.map((card, index) => (
          <div key={index} className="bg-surface-primary rounded-lg p-4 border border-border-light">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm text-text-secondary">{card.title}</span>
              <card.icon className={`w-4 h-4 ${card.color}`} />
            </div>
            
            <div className="flex items-end justify-between">
              <span className="text-2xl font-bold text-text-primary">
                {card.value}
              </span>
              
              {card.change !== 0 && (
                <div className="flex items-center space-x-1">
                  {getChangeIcon(card.changeType || 'neutral', card.change)}
                  <span className={`text-xs font-medium ${getChangeColor(card.changeType || 'neutral', card.change)}`}>
                    {Math.abs(card.change).toFixed(1)}%
                  </span>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Recent Activity */}
      <div>
        <h4 className="text-sm font-medium text-text-primary mb-3">
          Recent Activity
        </h4>
        <div className="space-y-2 max-h-32 overflow-y-auto">
          {recentUsage.length > 0 ? (
            recentUsage.slice(0, 5).map((usage, index) => (
              <div key={index} className="flex items-center justify-between py-1 text-xs">
                <div className="flex items-center space-x-2">
                  <div className={`w-2 h-2 rounded-full ${usage.success ? 'bg-green-500' : 'bg-red-500'}`}></div>
                  <span className="text-text-secondary">
                    {usage.method} {usage.endpoint}
                  </span>
                </div>
                <div className="flex items-center space-x-2">
                  <span className="text-text-secondary">
                    {usage.responseTime}ms
                  </span>
                  <Badge 
                    variant={usage.statusCode < 400 ? 'secondary' : 'destructive'}
                    className="text-xs"
                  >
                    {usage.statusCode}
                  </Badge>
                </div>
              </div>
            ))
          ) : (
            <div className="text-xs text-text-secondary text-center py-4">
              No recent activity
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default RealTimeStats;