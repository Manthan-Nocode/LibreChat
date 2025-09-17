import { useQuery } from '@tanstack/react-query';
import { Badge } from '@librechat/client';
import { AlertTriangle } from 'lucide-react';

interface ErrorAnalysisProps {
  period: { days: number };
  refreshKey: number;
}

const ErrorAnalysis: React.FC<ErrorAnalysisProps> = ({ period, refreshKey }) => {
  const { data, isLoading } = useQuery({
    queryKey: ['api-error-analysis', period.days, refreshKey],
    queryFn: async () => {
      const startDate = new Date(Date.now() - period.days * 24 * 60 * 60 * 1000);
      const endDate = new Date();
      const response = await fetch(`/api/university/api-monitoring/errors?startDate=${startDate.toISOString()}&endDate=${endDate.toISOString()}`);
      if (!response.ok) throw new Error('Failed to fetch error analysis');
      return response.json();
    },
  });

  if (isLoading) {
    return <div className="animate-pulse bg-surface-secondary rounded-lg p-6 h-64">Loading...</div>;
  }

  const errors = data?.data || [];

  return (
    <div className="bg-surface-secondary rounded-lg p-6 border border-border-light">
      <h3 className="text-lg font-semibold text-text-primary mb-6">Error Analysis</h3>
      {errors.length > 0 ? (
        <div className="space-y-4">
          {errors.map((error: any, index: number) => (
            <div key={index} className="bg-surface-primary rounded-lg p-4 border border-border-light">
              <div className="flex items-start justify-between">
                <div className="flex items-start space-x-3">
                  <AlertTriangle className="w-5 h-5 text-red-500 mt-0.5" />
                  <div>
                    <div className="font-medium text-text-primary">{error.endpoint}</div>
                    <div className="text-sm text-text-secondary">{error.errorMessage}</div>
                    <div className="text-xs text-text-secondary mt-1">
                      {error.count} occurrences • {error.affectedUserCount} users affected
                    </div>
                  </div>
                </div>
                <Badge variant="destructive">{error.statusCode}</Badge>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="text-center text-text-secondary py-8">
          <AlertTriangle className="mx-auto h-12 w-12 text-green-500 mb-4" />
          <div>No errors found for this period</div>
        </div>
      )}
    </div>
  );
};

export default ErrorAnalysis;