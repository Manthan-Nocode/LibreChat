import { useState, useEffect } from 'react';
import { RefreshCw } from 'lucide-react';
import { useAuthContext } from '~/hooks';
import { useToastContext } from '@librechat/client';
import { Card, CardContent, CardHeader } from '~/components/ui/card';
import { Button } from '~/components/ui/button';

interface BudgetData {
  budgets: any[];
  analytics: any;
  pagination: {
    page: number;
    limit: number;
    total: number;
    pages: number;
  };
  availableBusinessUnits?: string[];
}

/**
 * Shared hook for fetching budget data across all budget pages
 */
export function useBudgetData() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [budgetData, setBudgetData] = useState<BudgetData | null>(null);
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  const { token } = useAuthContext();
  const { showToast } = useToastContext();

  useEffect(() => {
    if (token && token.trim() && token.length > 10) {
      fetchBudgetData();
    }
  }, [token, refreshTrigger]);

  const fetchBudgetData = async () => {
    try {
      setLoading(true);
      setError(null);
      
      // REAL business units from the signup form - EXACT MATCH
      const realBusinessUnits = [
        'Operations',
        'Engineering', 
        'Marketing',
        'Sales',
        'HR',
        'Finance',
        'IT',
        'Legal',
        'Research & Development',
        'Customer Support',
        'Product Management',
        'Design'
      ];
      
      // Real API call to get actual budget data
      const response = await fetch('/api/company/budgets', {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });

      if (!response.ok) {
        if (response.status === 401) {
          throw new Error('Authentication expired. Please refresh the page.');
        } else if (response.status === 403) {
          throw new Error('Access denied. Admin privileges required.');
        }
        throw new Error(`Server error: ${response.status}`);
      }

      const result = await response.json();
      
      // Enhanced data with business units
      const enhancedData = {
        ...result.data,
        availableBusinessUnits: realBusinessUnits
      };
      
      setBudgetData(enhancedData);
      
    } catch (error: any) {
      console.error('Budget data fetch error:', error);
      setError(error.message || 'Failed to fetch budget data');
      showToast({ 
        message: error.message || 'Failed to fetch budget data', 
        status: 'error' 
      });
    } finally {
      setLoading(false);
    }
  };

  const refetch = () => {
    setRefreshTrigger(prev => prev + 1);
  };

  return {
    loading,
    error,
    budgetData,
    refetch
  };
}

/**
 * Loading skeleton component for budget pages
 */
export function BudgetLoading() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {[1, 2, 3].map((i) => (
          <Card key={i}>
            <CardHeader className="pb-2">
              <div className="h-4 bg-gray-200 rounded animate-pulse"></div>
            </CardHeader>
            <CardContent>
              <div className="h-8 bg-gray-100 rounded animate-pulse"></div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}

/**
 * Error component with retry button for budget pages
 */
export function BudgetError({ error, onRetry }: { error: string; onRetry: () => void }) {
  return (
    <Card>
      <CardContent className="pt-6">
        <div className="text-center">
          <p className="text-red-600 mb-4">{error}</p>
          <Button onClick={onRetry} variant="outline">
            <RefreshCw className="h-4 w-4 mr-2" />
            Try Again
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

/**
 * Hook for exporting budget data
 */
export function useBudgetExport() {
  const { token } = useAuthContext();
  const { showToast } = useToastContext();

  const exportBudgets = async (format: 'xlsx' | 'csv' | 'pdf', filters?: any) => {
    try {
      const queryParams = new URLSearchParams();
      queryParams.append('format', format);
      if (filters) {
        Object.entries(filters).forEach(([key, value]) => {
          if (value) queryParams.append(key, String(value));
        });
      }

      const response = await fetch(`/api/company/budgets/export?${queryParams.toString()}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });

      if (!response.ok) {
        throw new Error('Failed to export budgets');
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `budgets_export_${Date.now()}.${format}`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);

      showToast({ message: 'Budgets exported successfully', status: 'success' });
    } catch (error: any) {
      showToast({ message: `Export failed: ${error.message}`, status: 'error' });
    }
  };

  return { exportBudgets };
}
