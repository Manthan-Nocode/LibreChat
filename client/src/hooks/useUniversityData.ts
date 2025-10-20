import { useState } from 'react';

// Temporary stub to fix build issues
export const useExtensionLabsData = () => {
  const [data] = useState({
    dashboard: null,
    users: null,
    departments: null,
    reports: null,
    analytics: null,
    budgets: null,
  });

  // Return minimal interface to prevent build errors
  return {
    data,
    loading: false,
    error: null,
    connectionStatus: { 
      status: 'disconnected' as const,
      reconnectAttempts: 0 
    },
    refreshData: () => Promise.resolve(),
    getDashboard: () => Promise.resolve({}),
    getUsers: () => Promise.resolve([]),
    createUser: () => Promise.resolve({}),
    updateUser: () => Promise.resolve({}),
    deleteUser: () => Promise.resolve(),
    getDepartments: () => Promise.resolve([]),
    createDepartment: () => Promise.resolve({}),
    updateDepartment: () => Promise.resolve({}),
    deleteDepartment: () => Promise.resolve(),
    getReports: () => Promise.resolve([]),
    createReport: () => Promise.resolve({}),
    generateReport: () => Promise.resolve({}),
    getAnalytics: () => Promise.resolve({}),
    getBudgets: () => Promise.resolve([]),
  };
};

// Export legacy name as well
export const useUniversityData = useExtensionLabsData;