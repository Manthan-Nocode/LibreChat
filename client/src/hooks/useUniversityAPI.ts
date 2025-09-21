import { useState, useCallback } from 'react';

interface ApiCallOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  headers?: Record<string, string>;
  body?: any;
  params?: Record<string, any>;
  responseType?: 'json' | 'blob' | 'text';
}

interface ApiResponse<T = any> {
  data: T;
  status: number;
  statusText: string;
  headers: Headers;
}

class UniversityAPI {
  private baseUrl: string;
  private defaultHeaders: Record<string, string>;

  constructor() {
    this.baseUrl = process.env.REACT_APP_API_URL || 'http://localhost:3080/api';
    this.defaultHeaders = {
      'Content-Type': 'application/json',
    };
  }

  private async request<T = any>(
    endpoint: string,
    options: ApiCallOptions = {}
  ): Promise<ApiResponse<T>> {
    const {
      method = 'GET',
      headers = {},
      body,
      params,
      responseType = 'json'
    } = options;

    const url = new URL(`${this.baseUrl}${endpoint}`);

    // Add query parameters
    if (params) {
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined && value !== null) {
          url.searchParams.append(key, String(value));
        }
      });
    }

    // Get auth token
    const token = localStorage.getItem('token');
    const authHeaders = token ? { Authorization: `Bearer ${token}` } : {};

    const requestHeaders = {
      ...this.defaultHeaders,
      ...authHeaders,
      ...headers,
    };

    const config: RequestInit = {
      method,
      headers: requestHeaders,
    };

    if (body && method !== 'GET') {
      config.body = typeof body === 'string' ? body : JSON.stringify(body);
    }

    try {
      const response = await fetch(url.toString(), config);

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.message || `HTTP ${response.status}: ${response.statusText}`);
      }

      let data: T;
      if (responseType === 'blob') {
        data = await response.blob() as T;
      } else if (responseType === 'text') {
        data = await response.text() as T;
      } else {
        data = await response.json();
      }

      return {
        data,
        status: response.status,
        statusText: response.statusText,
        headers: response.headers,
      };
    } catch (error) {
      console.error(`API Error (${method} ${endpoint}):`, error);
      throw error;
    }
  }

  async get<T = any>(endpoint: string, options: Omit<ApiCallOptions, 'method'> = {}): Promise<ApiResponse<T>> {
    return this.request<T>(endpoint, { ...options, method: 'GET' });
  }

  async post<T = any>(endpoint: string, body?: any, options: Omit<ApiCallOptions, 'method' | 'body'> = {}): Promise<ApiResponse<T>> {
    return this.request<T>(endpoint, { ...options, method: 'POST', body });
  }

  async put<T = any>(endpoint: string, body?: any, options: Omit<ApiCallOptions, 'method' | 'body'> = {}): Promise<ApiResponse<T>> {
    return this.request<T>(endpoint, { ...options, method: 'PUT', body });
  }

  async delete<T = any>(endpoint: string, options: Omit<ApiCallOptions, 'method'> = {}): Promise<ApiResponse<T>> {
    return this.request<T>(endpoint, { ...options, method: 'DELETE' });
  }
}

export const useUniversityAPI = () => {
  const [isReady, setIsReady] = useState(false);
  const [authState, setAuthState] = useState({
    authenticated: false,
    loading: true,
    user: null
  });

  const api = new UniversityAPI();

  // Check authentication status
  const checkAuth = useCallback(async () => {
    try {
      const token = localStorage.getItem('token');
      if (!token) {
        setAuthState({
          authenticated: false,
          loading: false,
          user: null
        });
        setIsReady(false);
        return;
      }

      // Verify token by making a test call
      const response = await api.get('/auth/me');

      setAuthState({
        authenticated: true,
        loading: false,
        user: response.data
      });
      setIsReady(true);
    } catch (error) {
      console.error('Auth check failed:', error);
      localStorage.removeItem('token');
      setAuthState({
        authenticated: false,
        loading: false,
        user: null
      });
      setIsReady(false);
    }
  }, [api]);

  // Generic API call wrapper
  const apiCall = useCallback(async <T = any>(
    endpoint: string,
    options: ApiCallOptions = {}
  ): Promise<T> => {
    try {
      const response = await api.request<T>(endpoint, options);
      return response.data;
    } catch (error) {
      console.error('API call failed:', error);
      throw error;
    }
  }, [api]);

  // University-specific API methods
  const universityAPI = {
    // Dashboard
    getDashboard: (timeframe?: string, force?: boolean) =>
      apiCall('/university/admin/dashboard', { params: { timeframe, force } }),

    // Users
    getUsers: (filters?: any) =>
      apiCall('/university/admin/users', { params: filters }),

    createUser: (userData: any) =>
      apiCall('/university/admin/users', { method: 'POST', body: userData }),

    updateUser: (userId: string, userData: any) =>
      apiCall(`/university/admin/users/${userId}`, { method: 'PUT', body: userData }),

    deleteUser: (userId: string) =>
      apiCall(`/university/admin/users/${userId}`, { method: 'DELETE' }),

    // Departments
    getDepartments: () =>
      apiCall('/university/departments'),

    createDepartment: (departmentData: any) =>
      apiCall('/university/departments', { method: 'POST', body: departmentData }),

    updateDepartment: (deptId: string, departmentData: any) =>
      apiCall(`/university/departments/${deptId}`, { method: 'PUT', body: departmentData }),

    deleteDepartment: (deptId: string) =>
      apiCall(`/university/departments/${deptId}`, { method: 'DELETE' }),

    // Reports
    getReports: () =>
      apiCall('/university/reports'),

    createReport: (reportData: any) =>
      apiCall('/university/reports', { method: 'POST', body: reportData }),

    generateReport: (reportId: string, format: string = 'json') =>
      apiCall(`/university/reports/${reportId}/generate`, {
        params: { format },
        responseType: format === 'json' ? 'json' : 'blob' as any
      }),

    // Analytics
    getUsageAnalytics: (params?: any) =>
      apiCall('/university/analytics/usage', { params }),

    getCostAnalytics: (params?: any) =>
      apiCall('/university/analytics/costs', { params }),

    // Budgets
    getBudgets: () =>
      apiCall('/university/budget'),

    // Usage tracking
    getUsage: (filters?: any) =>
      apiCall('/university/usage', { params: filters }),

    createUsage: (usageData: any) =>
      apiCall('/university/usage', { method: 'POST', body: usageData }),
  };

  // Initialize on mount
  useState(() => {
    checkAuth();
  });

  return {
    api: universityAPI,
    apiCall,
    isReady,
    authState,
    checkAuth,
  };
};

export default useUniversityAPI;