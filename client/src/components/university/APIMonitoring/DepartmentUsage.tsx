import { useQuery } from '@tanstack/react-query';
import { Badge } from '@librechat/client';

interface DepartmentUsageProps {
  period: { days: number };
  refreshKey: number;
  detailed?: boolean;
}

const DepartmentUsage: React.FC<DepartmentUsageProps> = ({ period, refreshKey }) => {
  const { data, isLoading } = useQuery({
    queryKey: ['api-department-usage', period.days, refreshKey],
    queryFn: async () => {
      const startDate = new Date(Date.now() - period.days * 24 * 60 * 60 * 1000);
      const endDate = new Date();
      const response = await fetch(`/api/university/api-monitoring/departments?startDate=${startDate.toISOString()}&endDate=${endDate.toISOString()}`);
      if (!response.ok) throw new Error('Failed to fetch department usage');
      return response.json();
    },
  });

  if (isLoading) {
    return <div className="animate-pulse bg-surface-secondary rounded-lg p-6 h-64">Loading...</div>;
  }

  return (
    <div className="bg-surface-secondary rounded-lg p-6 border border-border-light">
      <h3 className="text-lg font-semibold text-text-primary mb-6">Department Usage</h3>
      <div className="space-y-4">
        {(data?.data || []).map((dept: any, index: number) => (
          <div key={index} className="flex justify-between items-center">
            <div>
              <div className="font-medium">{dept._id}</div>
              <div className="text-sm text-text-secondary">{dept.totalRequests} requests • {dept.uniqueUserCount} users</div>
            </div>
            <Badge variant="secondary">${dept.totalCost.toFixed(4)}</Badge>
          </div>
        ))}
      </div>
    </div>
  );
};

export default DepartmentUsage;