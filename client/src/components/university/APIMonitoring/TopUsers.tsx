import { useQuery } from '@tanstack/react-query';
import { Badge } from '@librechat/client';

interface TopUsersProps {
  period: { days: number };
  refreshKey: number;
  detailed?: boolean;
}

const TopUsers: React.FC<TopUsersProps> = ({ period, refreshKey }) => {
  const { data, isLoading } = useQuery({
    queryKey: ['api-top-users', period.days, refreshKey],
    queryFn: async () => {
      const startDate = new Date(Date.now() - period.days * 24 * 60 * 60 * 1000);
      const endDate = new Date();
      const response = await fetch(`/api/university/api-monitoring/top-users?startDate=${startDate.toISOString()}&endDate=${endDate.toISOString()}`);
      if (!response.ok) throw new Error('Failed to fetch top users');
      return response.json();
    },
  });

  if (isLoading) {
    return <div className="animate-pulse bg-surface-secondary rounded-lg p-6 h-64">Loading...</div>;
  }

  return (
    <div className="bg-surface-secondary rounded-lg p-6 border border-border-light">
      <h3 className="text-lg font-semibold text-text-primary mb-6">Top Users</h3>
      <div className="space-y-4">
        {(data?.data || []).map((user: any, index: number) => (
          <div key={index} className="flex justify-between items-center">
            <div>
              <div className="font-medium">{user.user?.name || 'Unknown User'}</div>
              <div className="text-sm text-text-secondary">{user.totalRequests} requests</div>
            </div>
            <Badge variant="secondary">${user.totalCost.toFixed(4)}</Badge>
          </div>
        ))}
      </div>
    </div>
  );
};

export default TopUsers;