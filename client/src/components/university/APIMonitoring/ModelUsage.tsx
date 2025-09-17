import { useQuery } from '@tanstack/react-query';
import { Badge } from '@librechat/client';

interface ModelUsageProps {
  period: { days: number };
  refreshKey: number;
  detailed?: boolean;
}

const ModelUsage: React.FC<ModelUsageProps> = ({ period, refreshKey }) => {
  const { data, isLoading } = useQuery({
    queryKey: ['api-model-usage', period.days, refreshKey],
    queryFn: async () => {
      const startDate = new Date(Date.now() - period.days * 24 * 60 * 60 * 1000);
      const endDate = new Date();
      const response = await fetch(`/api/university/api-monitoring/models?startDate=${startDate.toISOString()}&endDate=${endDate.toISOString()}`);
      if (!response.ok) throw new Error('Failed to fetch model usage');
      return response.json();
    },
  });

  if (isLoading) {
    return <div className="animate-pulse bg-surface-secondary rounded-lg p-6 h-64">Loading...</div>;
  }

  return (
    <div className="bg-surface-secondary rounded-lg p-6 border border-border-light">
      <h3 className="text-lg font-semibold text-text-primary mb-6">Model Usage</h3>
      <div className="space-y-4">
        {(data?.data || []).map((model: any, index: number) => (
          <div key={index} className="flex justify-between items-center">
            <div>
              <div className="font-medium">{model._id}</div>
              <div className="text-sm text-text-secondary">{model.totalRequests} requests • {model.totalTokens} tokens</div>
            </div>
            <Badge variant="secondary">${model.totalCost.toFixed(4)}</Badge>
          </div>
        ))}
      </div>
    </div>
  );
};

export default ModelUsage;