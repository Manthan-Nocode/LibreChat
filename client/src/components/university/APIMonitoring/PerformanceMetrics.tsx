import { useQuery } from '@tanstack/react-query';
import { Badge } from '@librechat/client';
import { Clock, Zap } from 'lucide-react';

interface PerformanceMetricsProps {
  period: { days: number };
  refreshKey: number;
}

const PerformanceMetrics: React.FC<PerformanceMetricsProps> = ({ period, refreshKey }) => {
  const { data, isLoading } = useQuery({
    queryKey: ['api-performance-metrics', period.days, refreshKey],
    queryFn: async () => {
      const startDate = new Date(Date.now() - period.days * 24 * 60 * 60 * 1000);
      const endDate = new Date();
      const response = await fetch(`/api/university/api-monitoring/performance?startDate=${startDate.toISOString()}&endDate=${endDate.toISOString()}`);
      if (!response.ok) throw new Error('Failed to fetch performance metrics');
      return response.json();
    },
  });

  if (isLoading) {
    return <div className="animate-pulse bg-surface-secondary rounded-lg p-6 h-64">Loading...</div>;
  }

  const metrics = data?.data || [];

  return (
    <div className="bg-surface-secondary rounded-lg p-6 border border-border-light">
      <h3 className="text-lg font-semibold text-text-primary mb-6">Performance Metrics</h3>
      <div className="space-y-4">
        {metrics.map((metric: any, index: number) => (
          <div key={index} className="bg-surface-primary rounded-lg p-4 border border-border-light">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <div className="flex items-center space-x-2">
                  <Clock className="w-4 h-4 text-blue-500" />
                  <span className="font-medium text-text-primary">{metric._id}</span>
                </div>
              </div>
              <div className="text-right">
                <div className="text-sm font-medium text-text-primary">
                  {Math.round(metric.overallAvgResponseTime)}ms avg
                </div>
                <div className="text-xs text-text-secondary">
                  {metric.totalRequests} requests
                </div>
              </div>
            </div>
            
            <div className="mt-3 flex items-center justify-between">
              <div className="flex items-center space-x-4">
                <div className="text-xs text-text-secondary">
                  Error Rate: {(metric.errorRate * 100).toFixed(1)}%
                </div>
              </div>
              <div className="flex items-center space-x-2">
                {metric.errorRate > 0.05 ? (
                  <Badge variant="destructive">High Error Rate</Badge>
                ) : metric.overallAvgResponseTime > 1000 ? (
                  <Badge variant="secondary">Slow</Badge>
                ) : (
                  <Badge variant="secondary" className="bg-green-100 text-green-800">Good</Badge>
                )}
              </div>
            </div>
          </div>
        ))}
        
        {metrics.length === 0 && (
          <div className="text-center text-text-secondary py-8">
            <Zap className="mx-auto h-12 w-12 text-gray-400 mb-4" />
            <div>No performance data available for this period</div>
          </div>
        )}
      </div>
    </div>
  );
};

export default PerformanceMetrics;