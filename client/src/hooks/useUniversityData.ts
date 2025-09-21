import { useState, useEffect, useCallback } from 'react';
import { useUniversityAPI } from './useUniversityAPI';
import { useUniversityWebSocket } from './useUniversityWebSocket';

interface UniversityData {
  dashboard: DashboardData | null;
  users: UserData[] | null;
  departments: DepartmentData[] | null;
  reports: ReportData[] | null;
  analytics: AnalyticsData | null;
  budgets: BudgetData[] | null;
}

export const useUniversityData = () => {
  const [data, setData] = useState<UniversityData>({
    dashboard: null,
    users: null,
    departments: null,
    reports: null,
    analytics: null,
    budgets: null
  });

  const [loading, setLoading] = useState<Record<keyof UniversityData, boolean>>({
    dashboard: false,
    users: false,
    departments: false,
    reports: false,
    analytics: false,
    budgets: false
  });

  const [errors, setErrors] = useState<Record<keyof UniversityData, string | null>>({
    dashboard: null,
    users: null,
    departments: null,
    reports: null,
    analytics: null,
    budgets: null
  });

  const api = useUniversityAPI();

  // WebSocket for real-time updates
  const { connectionStatus } = useUniversityWebSocket({
    endpoint: '/university/admin',
    onMessage: handleWebSocketMessage
  });

  function handleWebSocketMessage(message: any) {
    switch (message.type) {
      case 'usage_update':
        // Update dashboard metrics in real-time
        refreshDashboard();
        break;
      case 'budget_alert':
        // Update budget status
        refreshBudgets();
        break;
      case 'user_added':
      case 'user_updated':
      case 'user_deleted':
        // Refresh users list
        refreshUsers();
        break;
    }
  }

  // Fetch functions for each data type
  const fetchDashboard = useCallback(async (force = false) => {
    if (loading.dashboard && !force) return;

    setLoading(prev => ({ ...prev, dashboard: true }));
    setErrors(prev => ({ ...prev, dashboard: null }));

    try {
      const response = await api.get('/admin/dashboard', {
        params: { force: force ? '1' : '0' }
      });

      setData(prev => ({ ...prev, dashboard: response.data }));
    } catch (error) {
      setErrors(prev => ({
        ...prev,
        dashboard: error instanceof Error ? error.message : 'Failed to fetch dashboard'
      }));
    } finally {
      setLoading(prev => ({ ...prev, dashboard: false }));
    }
  }, [api, loading.dashboard]);

  const fetchUsers = useCallback(async (filters: any = {}) => {
    setLoading(prev => ({ ...prev, users: true }));
    setErrors(prev => ({ ...prev, users: null }));

    try {
      const response = await api.get('/admin/users', { params: filters });
      setData(prev => ({ ...prev, users: response.data.users }));
    } catch (error) {
      setErrors(prev => ({
        ...prev,
        users: error instanceof Error ? error.message : 'Failed to fetch users'
      }));
    } finally {
      setLoading(prev => ({ ...prev, users: false }));
    }
  }, [api]);

  const fetchDepartments = useCallback(async () => {
    setLoading(prev => ({ ...prev, departments: true }));
    setErrors(prev => ({ ...prev, departments: null }));

    try {
      const response = await api.get('/departments');
      setData(prev => ({ ...prev, departments: response.data.departments }));
    } catch (error) {
      setErrors(prev => ({
        ...prev,
        departments: error instanceof Error ? error.message : 'Failed to fetch departments'
      }));
    } finally {
      setLoading(prev => ({ ...prev, departments: false }));
    }
  }, [api]);

  const fetchReports = useCallback(async () => {
    setLoading(prev => ({ ...prev, reports: true }));
    setErrors(prev => ({ ...prev, reports: null }));

    try {
      const response = await api.get('/reports');
      setData(prev => ({
        ...prev,
        reports: response.data.reports,
      }));
    } catch (error) {
      setErrors(prev => ({
        ...prev,
        reports: error instanceof Error ? error.message : 'Failed to fetch reports'
      }));
    } finally {
      setLoading(prev => ({ ...prev, reports: false }));
    }
  }, [api]);

  const fetchAnalytics = useCallback(async (params: any = {}) => {
    setLoading(prev => ({ ...prev, analytics: true }));
    setErrors(prev => ({ ...prev, analytics: null }));

    try {
      const [usageResponse, costResponse] = await Promise.all([
        api.get('/analytics/usage', { params }),
        api.get('/analytics/costs', { params })
      ]);

      setData(prev => ({
        ...prev,
        analytics: {
          usage: usageResponse.data,
          costs: costResponse.data,
          generatedAt: new Date().toISOString()
        }
      }));
    } catch (error) {
      setErrors(prev => ({
        ...prev,
        analytics: error instanceof Error ? error.message : 'Failed to fetch analytics'
      }));
    } finally {
      setLoading(prev => ({ ...prev, analytics: false }));
    }
  }, [api]);

  const fetchBudgets = useCallback(async () => {
    setLoading(prev => ({ ...prev, budgets: true }));
    setErrors(prev => ({ ...prev, budgets: null }));

    try {
      const response = await api.get('/budget');
      setData(prev => ({ ...prev, budgets: response.data.budgets }));
    } catch (error) {
      setErrors(prev => ({
        ...prev,
        budgets: error instanceof Error ? error.message : 'Failed to fetch budgets'
      }));
    } finally {
      setLoading(prev => ({ ...prev, budgets: false }));
    }
  }, [api]);

  // CRUD operations
  const createUser = useCallback(async (userData: any) => {
    const response = await api.post('/admin/users', userData);
    await fetchUsers(); // Refresh users list
    return response.data;
  }, [api, fetchUsers]);

  const updateUser = useCallback(async (userId: string, userData: any) => {
    const response = await api.put(`/admin/users/${userId}`, userData);
    await fetchUsers(); // Refresh users list
    return response.data;
  }, [api, fetchUsers]);

  const deleteUser = useCallback(async (userId: string) => {
    await api.delete(`/admin/users/${userId}`);
    await fetchUsers(); // Refresh users list
  }, [api, fetchUsers]);

  const createDepartment = useCallback(async (departmentData: any) => {
    const response = await api.post('/departments', departmentData);
    await fetchDepartments(); // Refresh departments list
    return response.data;
  }, [api, fetchDepartments]);

  const updateDepartment = useCallback(async (deptId: string, departmentData: any) => {
    const response = await api.put(`/departments/${deptId}`, departmentData);
    await fetchDepartments(); // Refresh departments list
    return response.data;
  }, [api, fetchDepartments]);

  const deleteDepartment = useCallback(async (deptId: string) => {
    await api.delete(`/departments/${deptId}`);
    await fetchDepartments(); // Refresh departments list
  }, [api, fetchDepartments]);

  const createReport = useCallback(async (reportData: any) => {
    const response = await api.post('/reports', reportData);
    await fetchReports(); // Refresh reports list
    return response.data;
  }, [api, fetchReports]);

  const generateReport = useCallback(async (reportId: string, format = 'json') => {
    const response = await api.get(`/reports/${reportId}/generate`, {
      params: { format },
      responseType: format === 'json' ? 'json' : 'blob'
    });
    return response.data;
  }, [api]);

  // Refresh functions (for manual refresh)
  const refreshDashboard = useCallback(() => fetchDashboard(true), [fetchDashboard]);
  const refreshUsers = useCallback(() => fetchUsers(), [fetchUsers]);
  const refreshDepartments = useCallback(() => fetchDepartments(), [fetchDepartments]);
  const refreshReports = useCallback(() => fetchReports(), [fetchReports]);
  const refreshAnalytics = useCallback(() => fetchAnalytics(), [fetchAnalytics]);
  const refreshBudgets = useCallback(() => fetchBudgets(), [fetchBudgets]);

  // Auto-refresh on mount
  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  return {
    data,
    loading,
    errors,
    connectionStatus,

    // Fetch functions
    fetchDashboard,
    fetchUsers,
    fetchDepartments,
    fetchReports,
    fetchAnalytics,
    fetchBudgets,

    // CRUD operations
    createUser,
    updateUser,
    deleteUser,
    createDepartment,
    updateDepartment,
    deleteDepartment,
    createReport,
    generateReport,

    // Refresh functions
    refreshDashboard,
    refreshUsers,
    refreshDepartments,
    refreshReports,
    refreshAnalytics,
    refreshBudgets
  };
};

// Type definitions
interface DashboardData {
  summary: {
    totalUsers: number;
    activeUsers: number;
    totalRequests: number;
    totalCost: number;
    systemHealth: string;
  };
  alerts: Array<{
    type: string;
    message: string;
    severity: 'low' | 'medium' | 'high' | 'critical';
    timestamp: string;
  }>;
  recentActivity: Array<{
    type: string;
    description: string;
    timestamp: string;
  }>;
  generatedAt: string;
}

interface UserData {
  _id: string;
  name: string;
  email: string;
  role: string;
  department: string;
  status: string;
  quota: {
    monthlyBudget: number;
    dailyTokenLimit: number;
    currentSpent: number;
    tokensUsed: number;
  };
  stats: {
    totalRequests: number;
    totalCost: number;
    averageLatency: number;
    lastActive: string;
  };
  createdAt: string;
  updatedAt: string;
}

interface DepartmentData {
  _id: string;
  name: string;
  code: string;
  universityId: string;
  head: {
    name: string;
    email: string;
  };
  members: Array<{
    name: string;
    email: string;
    role: string;
  }>;
  budgetAllocation: number;
  quotaLimits: {
    monthly: number;
    daily: number;
    perUser: number;
  };
  metrics: {
    totalUsers: number;
    activeUsers: number;
    totalSpent: number;
    totalTokens: number;
  };
  status: string;
}

interface ReportData {
  _id: string;
  name: string;
  type: string;
  parameters: {
    dateRange: {
      start: string;
      end: string;
    };
    filters: any;
    groupBy: string[];
    metrics: string[];
  };
  schedule: {
    frequency: string;
    enabled: boolean;
    nextRun?: string;
  };
  output: {
    format: string;
    destination: string;
  };
  lastRun?: {
    timestamp: string;
    status: string;
    recordCount: number;
    fileSize: number;
    duration: number;
  };
  createdAt: string;
  updatedAt: string;
}

interface AnalyticsData {
  usage: {
    usage: Array<{
      period: string;
      totalRequests: number;
      totalTokens: number;
      totalCost: number;
      avgLatency: number;
      successRate: number;
    }>;
    topModels: Array<{
      model: string;
      totalCost: number;
      totalTokens: number;
      requestCount: number;
    }>;
    topDepartments: Array<{
      department: string;
      totalCost: number;
      totalTokens: number;
      requestCount: number;
    }>;
    timeframe: string;
    groupBy: string;
    generatedAt: string;
  };
  costs: {
    costBreakdown: Array<{
      name: string;
      totalCost: number;
      totalTokens: number;
      requestCount: number;
      avgCostPerRequest: number;
    }>;
    breakdown: string;
    timeframe: string;
    generatedAt: string;
  };
}

interface BudgetData {
  _id: string;
  universityId: string;
  period: {
    type: string;
    startDate: string;
    endDate: string;
  };
  allocations: {
    total: number;
    departments: Array<{
      departmentId: string;
      name: string;
      allocated: number;
      spent: number;
      remaining: number;
    }>;
    models: Array<{
      model: string;
      allocated: number;
      spent: number;
      costPerToken: number;
    }>;
  };
  spent: {
    total: number;
    byDepartment: Map<string, number>;
    byModel: Map<string, number>;
    byUser: Map<string, number>;
  };
  alerts: Array<{
    type: string;
    threshold: number;
    triggered: boolean;
    triggeredAt?: string;
    message: string;
  }>;
  status: string;
}