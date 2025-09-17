import { useQuery } from '@tanstack/react-query';
import { Badge } from '@librechat/client';

interface Period {
  label: string;
  value: string;
  days: number;
}

interface CategoryUsageProps {
  period: Period;
  refreshKey: number;
  detailed?: boolean;
}

const CategoryUsage: React.FC<CategoryUsageProps> = ({ period, refreshKey, detailed = false }) => {
  const { data: categoryData, isLoading } = useQuery({
    queryKey: ['api-category-usage', period.value, refreshKey],
    queryFn: async () => {
      const startDate = new Date(Date.now() - period.days * 24 * 60 * 60 * 1000);
      const endDate = new Date();
      const response = await fetch(`/api/university/api-monitoring/categories?startDate=${startDate.toISOString()}&endDate=${endDate.toISOString()}`);
      if (!response.ok) throw new Error('Failed to fetch category data');
      return response.json();
    },
    refetchInterval: 30000,
  });

  if (isLoading) {
    return (
      <div className="bg-surface-secondary rounded-lg p-6 border border-border-light">
        <div className="animate-pulse space-y-4">
          <div className="h-6 bg-surface-primary rounded w-1/3"></div>
          <div className="space-y-2">
            {[...Array(5)].map((_, i) => (
              <div key={i} className="h-4 bg-surface-primary rounded"></div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  const categories = categoryData?.data || [];

  return (
    <div className="bg-surface-secondary rounded-lg p-6 border border-border-light">
      <h3 className="text-lg font-semibold text-text-primary mb-6">
        API Usage by Category
      </h3>
      
      <div className="space-y-4">
        {categories.map((category: any, index: number) => (
          <div key={index} className="flex items-center justify-between py-2">
            <div className="flex items-center space-x-3">
              <Badge variant="secondary" className="capitalize">
                {category._id}
              </Badge>
              <span className="text-sm text-text-secondary">
                {category.totalRequests} requests
              </span>
            </div>
            <div className="text-right">
              <div className="text-sm font-medium text-text-primary">
                ${category.totalCost.toFixed(4)}
              </div>
              <div className="text-xs text-text-secondary">
                {Math.round(category.avgResponseTime)}ms avg
              </div>
            </div>
          </div>
        ))}
        
        {categories.length === 0 && (
          <div className="text-center text-text-secondary py-8">
            No category data available for this period
          </div>
        )}
      </div>
    </div>
  );
};

export default CategoryUsage;