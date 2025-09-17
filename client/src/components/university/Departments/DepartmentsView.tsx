import { useState, useEffect, useMemo } from 'react';
import {
  Plus,
  Search,
  Users,
  DollarSign,
  Calendar,
  Settings,
  MoreVertical,
  Edit,
  Trash2,
  UserPlus,
  Eye,
  RefreshCw
} from 'lucide-react';
import { cn } from '~/utils';
import { useToastContext } from '@librechat/client';
import { useAuthContext } from '~/hooks';
import { Card, CardHeader, CardTitle, CardContent } from '~/components/ui/card';
import { Button } from '~/components/ui/button';
import { Input } from '~/components/ui/input';
import { Badge } from '~/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '~/components/ui/table';
import CreateDepartmentModal from './CreateDepartmentModal';
import EditDepartmentModal from './EditDepartmentModal';
import AssignUsersModal from './AssignUsersModal';

interface Department {
  _id: string;
  name: string;
  code: string;
  description?: string;
  head?: {
    userId?: string;
    name?: string;
    email?: string;
  };
  settings: {
    defaultBudget: number;
    defaultDailyAPILimit: number;
    defaultMonthlyAPILimit: number;
    allowedModels: string[];
    autoEnrollment: {
      enabled: boolean;
      emailDomains: string[];
      emailPatterns: string[];
    };
  };
  stats: {
    userCount: number;
    activeUsers: number;
    totalAPICallsThisMonth: number;
    totalCostThisMonth: number;
    lastActivityAt?: string;
  };
  status: 'active' | 'inactive' | 'archived';
  createdAt: string;
  updatedAt: string;
}

interface DepartmentsResponse {
  success: boolean;
  departments: Department[];
  pagination: {
    currentPage: number;
    totalPages: number;
    total: number;
    hasNext: boolean;
    hasPrev: boolean;
  };
}

export default function DepartmentsView() {
  const { showToast } = useToastContext();
  const { token } = useAuthContext();
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive' | 'archived'>('active');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showAssignUsersModal, setShowAssignUsersModal] = useState(false);
  const [selectedDepartment, setSelectedDepartment] = useState<Department | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [pagination, setPagination] = useState<DepartmentsResponse['pagination'] | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const filteredDepartments = useMemo(() => {
    return departments.filter(dept => {
      const matchesSearch = dept.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
                          dept.code?.toLowerCase().includes(searchTerm.toLowerCase()) ||
                          dept.description?.toLowerCase().includes(searchTerm.toLowerCase());
      const matchesStatus = statusFilter === 'all' || dept.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [departments, searchTerm, statusFilter]);

  const fetchDepartments = async () => {
    try {
      setLoading(true);
      const response = await fetch(`/api/university/departments?page=${currentPage}&status=${statusFilter}&search=${searchTerm}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        credentials: 'include'
      });
      
      if (response.ok) {
        const data: DepartmentsResponse = await response.json();
        setDepartments(data.departments);
        setPagination(data.pagination);
      } else {
        if (response.status === 401) {
          console.error('❌ 401 Unauthorized when fetching departments - User needs to log in');
          showToast({
            message: 'Authentication Error: Your session has expired. Please log in again.',
            status: 'error'
          });
        } else {
          console.error('Failed to fetch departments:', response.status, response.statusText);
        }
        setDepartments([]);
      }
    } catch (error) {
      console.error('Network error fetching departments:', error);
      setDepartments([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDepartments();
  }, [currentPage, statusFilter]);

  const handleCreateDepartment = () => {
    setShowCreateModal(true);
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      // Add minimum loading time for better UX (1.5 seconds)
      const [, ] = await Promise.all([
        fetchDepartments(),
        new Promise(resolve => setTimeout(resolve, 1500))
      ]);
      
      showToast({
        message: 'Department stats refreshed successfully',
        status: 'success',
        duration: 3000
      });
    } catch (error) {
      showToast({
        message: 'Failed to refresh department stats',
        status: 'error',
        duration: 5000
      });
    } finally {
      setRefreshing(false);
    }
  };

  const handleCreateSubmit = async (departmentData: any) => {
    try {
      console.log('🚀 Creating department with data:', departmentData);
      
      const response = await fetch('/api/university/departments', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        credentials: 'include',
        body: JSON.stringify(departmentData)
      });

      console.log('📡 Response status:', response.status);
      console.log('📡 Response headers:', Object.fromEntries(response.headers.entries()));

      if (response.ok) {
        const result = await response.json();
        showToast({
          message: `Department "${result.department.name}" has been created successfully`,
          status: 'success',
          duration: 5000
        });
        fetchDepartments(); // Refresh the list
        setShowCreateModal(false);
      } else {
        let errorMessage = 'Failed to create department';
        let fieldErrors: { name?: string; code?: string } = {};
        
        if (response.status === 401) {
          errorMessage = 'Authentication required. Please log in again.';
          console.log('❌ 401 Unauthorized - User needs to log in');
        } else if (response.status === 409) {
          try {
            const error = await response.json();
            console.log('❌ 409 Conflict - Error response:', error);
            
            // Parse specific field conflicts from error response
            if (error.message?.includes('name') || error.message?.includes('Name')) {
              fieldErrors.name = 'Department name already exists';
            }
            if (error.message?.includes('code') || error.message?.includes('Code')) {
              fieldErrors.code = 'Department code already exists';
            }
            
            errorMessage = error.message || 'Department with this name or code already exists';
          } catch (parseError) {
            console.log('❌ Failed to parse 409 error response:', parseError);
            errorMessage = 'Department with this name or code already exists';
          }
        } else {
          try {
            const error = await response.json();
            console.log('❌ Error response:', error);
            errorMessage = error.message || errorMessage;
          } catch (parseError) {
            console.log('❌ Failed to parse error response:', parseError);
            errorMessage = `Server error (${response.status}): ${response.statusText}`;
          }
        }
        
        // Create a custom error with field information
        const submissionError = new Error(errorMessage);
        if (Object.keys(fieldErrors).length > 0) {
          (submissionError as any).fieldErrors = fieldErrors;
        }
        
        throw submissionError;
      }
    } catch (error) {
      console.error('❌ Error creating department:', error);
      // Re-throw the error to be handled by the modal
      throw error;
    }
  };

  const handleEditDepartment = (department: Department) => {
    setSelectedDepartment(department);
    setShowEditModal(true);
  };

  const handleEditSubmit = () => {
    fetchDepartments(); // Refresh the list
  };

  const handleDeleteDepartment = async (department: Department) => {
    if (!confirm(`Are you sure you want to delete "${department.name}"? This action cannot be undone.`)) {
      return;
    }
    
    showToast({
      message: `Removing department "${department.name}"...`,
      status: 'info',
      duration: 3000
    });

    try {
      const response = await fetch(`/api/university/departments/${department._id}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        credentials: 'include'
      });

      if (response.ok) {
        showToast({
          message: `Department "${department.name}" has been successfully removed`,
          status: 'success',
          duration: 5000
        });
        fetchDepartments();
      } else {
        showToast({
          message: `Failed to delete "${department.name}". Please try again.`,
          status: 'error',
          duration: 7000
        });
      }
    } catch (error) {
      showToast({
        message: `Failed to delete "${department.name}". Please check your connection.`,
        status: 'error',
        duration: 7000
      });
    }
  };

  const handleAssignUsers = (department: Department) => {
    setSelectedDepartment(department);
    setShowAssignUsersModal(true);
  };

  const handleAssignUsersSubmit = () => {
    fetchDepartments(); // Refresh the list
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(amount);
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', { 
      year: 'numeric', 
      month: 'short', 
      day: 'numeric' 
    });
  };

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="text-center">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent mx-auto mb-4" />
          <p className="text-text-secondary">Loading departments...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col bg-surface-primary">
      {/* Header */}
      <div className="border-b border-border-light p-6 dark:border-gray-600">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-text-primary">Department Management</h1>
            <p className="text-text-secondary mt-1">Manage university departments and their settings</p>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={handleRefresh}
              disabled={refreshing}
              className={cn(
                "flex items-center gap-2 rounded-lg border px-4 py-2 text-text-primary transition-all duration-200",
                refreshing 
                  ? "border-primary bg-primary/10 cursor-not-allowed" 
                  : "border-border-light hover:bg-surface-hover hover:border-primary/40"
              )}
              title={refreshing ? "Refreshing department stats..." : "Refresh department stats"}
            >
              <RefreshCw className={cn(
                "h-4 w-4 transition-all duration-200", 
                refreshing && "animate-spin text-primary"
              )} />
              <span className="font-medium">
                {refreshing ? 'Refreshing...' : 'Refresh'}
              </span>
            </button>
            <button
              onClick={handleCreateDepartment}
              className="flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-white hover:bg-primary/90"
            >
              <Plus className="h-4 w-4" />
              Create Department
            </button>
          </div>
        </div>

        {/* Search and Filters */}
        <div className="bg-surface-secondary rounded-lg p-4 mt-6">
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-secondary" />
              <input
                type="text"
                placeholder="Search departments..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full rounded-lg border border-border-light bg-surface-primary pl-10 pr-4 py-2 text-text-primary placeholder-text-secondary focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all duration-200"
              />
            </div>
            
            {/* Status Filter Pills */}
            <div className="flex items-center gap-2">
              <span className="text-text-secondary text-sm font-medium">Status:</span>
              <div className="flex rounded-lg border border-border-light bg-surface-primary p-1">
                {[
                  { value: 'all', label: 'All' },
                  { value: 'active', label: 'Active' },
                  { value: 'inactive', label: 'Inactive' },
                  { value: 'archived', label: 'Archived' }
                ].map((filter) => (
                  <button
                    key={filter.value}
                    onClick={() => setStatusFilter(filter.value as any)}
                    className={cn(
                      "px-3 py-1 text-sm font-medium rounded-md transition-all duration-200",
                      statusFilter === filter.value
                        ? "bg-primary text-primary-foreground shadow-sm"
                        : "text-text-secondary hover:text-text-primary hover:bg-surface-hover"
                    )}
                  >
                    {filter.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Department Management Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6 p-6 border-b border-border-light dark:border-gray-600">
        <div className="bg-surface-secondary rounded-lg p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-text-secondary text-sm font-medium">Total Departments</p>
              <p className="text-2xl font-bold text-text-primary">{pagination?.total || 0}</p>
              <p className="text-xs text-text-secondary mt-1">
                {departments.filter(d => d.status === 'active').length} active
              </p>
            </div>
            <div className="p-3 bg-blue-100 dark:bg-blue-900 rounded-full">
              <Settings className="h-6 w-6 text-blue-600 dark:text-blue-400" />
            </div>
          </div>
        </div>
        
        <div className="bg-surface-secondary rounded-lg p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-text-secondary text-sm font-medium">Total Users</p>
              <p className="text-2xl font-bold text-text-primary">
                {departments.reduce((sum, dept) => sum + dept.stats.userCount, 0)}
              </p>
              <p className="text-xs text-text-secondary mt-1">
                {departments.reduce((sum, dept) => sum + dept.stats.activeUsers, 0)} active
              </p>
            </div>
            <div className="p-3 bg-green-100 dark:bg-green-900 rounded-full">
              <Users className="h-6 w-6 text-green-600 dark:text-green-400" />
            </div>
          </div>
        </div>
        
        <div className="bg-surface-secondary rounded-lg p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-text-secondary text-sm font-medium">Department Heads</p>
              <p className="text-2xl font-bold text-text-primary">
                {departments.filter(dept => dept.head?.name).length}
              </p>
              <p className="text-xs text-text-secondary mt-1">
                {departments.filter(dept => !dept.head?.name).length} unassigned
              </p>
            </div>
            <div className="p-3 bg-orange-100 dark:bg-orange-900 rounded-full">
              <UserPlus className="h-6 w-6 text-orange-600 dark:text-orange-400" />
            </div>
          </div>
        </div>
        
        <div className="bg-surface-secondary rounded-lg p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-text-secondary text-sm font-medium">Avg Users/Dept</p>
              <p className="text-2xl font-bold text-text-primary">
                {departments.length > 0 ? 
                  Math.round(departments.reduce((sum, dept) => sum + dept.stats.userCount, 0) / departments.length) : 0
                }
              </p>
              <p className="text-xs text-text-secondary mt-1">
                per department
              </p>
            </div>
            <div className="p-3 bg-purple-100 dark:bg-purple-900 rounded-full">
              <Calendar className="h-6 w-6 text-purple-600 dark:text-purple-400" />
            </div>
          </div>
        </div>
      </div>

      {/* Departments Table */}
      <div className="flex-1 overflow-auto">
        <div className="p-6">
          <div className="overflow-x-auto rounded-lg border border-border-light" style={{
            scrollbarWidth: 'thin',
            scrollbarColor: '#CBD5E1 #F1F5F9'
          }}>
            <style jsx>{`
              div::-webkit-scrollbar {
                height: 8px;
              }
              div::-webkit-scrollbar-track {
                background: #F1F5F9;
                border-radius: 4px;
              }
              div::-webkit-scrollbar-thumb {
                background: #CBD5E1;
                border-radius: 4px;
              }
              div::-webkit-scrollbar-thumb:hover {
                background: #94A3B8;
              }
            `}</style>
            <table className="w-full min-w-[1200px]">
              <thead className="bg-surface-secondary">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-text-secondary">
                    Department
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-text-secondary hidden md:table-cell">
                    Head
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-text-secondary">
                    Users
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-text-secondary hidden lg:table-cell">
                    Budget
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-text-secondary">
                    API Usage
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-text-secondary">
                    Status
                  </th>
                  <th className="px-6 py-3 text-right text-xs font-medium uppercase tracking-wider text-text-secondary">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-light bg-surface-primary">
                {filteredDepartments.map((department) => (
                  <tr key={department._id} className="hover:bg-surface-hover">
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div>
                        <div className="text-sm font-medium text-text-primary">
                          {department.name}
                        </div>
                        <div className="text-sm text-text-secondary">
                          {department.code}
                        </div>
                        {department.description && (
                          <div className="text-xs text-text-secondary mt-1">
                            {department.description}
                          </div>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap hidden md:table-cell">
                      {department.head?.name ? (
                        <div>
                          <div className="text-sm font-medium text-text-primary">
                            {department.head.name}
                          </div>
                          <div className="text-sm text-text-secondary">
                            {department.head.email}
                          </div>
                        </div>
                      ) : (
                        <span className="text-sm text-text-secondary">Not assigned</span>
                      )}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm text-text-primary">
                        {department.stats.activeUsers}/{department.stats.userCount}
                      </div>
                      <div className="text-xs text-text-secondary">
                        Active/Total
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap hidden lg:table-cell">
                      <div className="text-sm text-text-primary">
                        {formatCurrency(department.settings.defaultBudget)}
                      </div>
                      <div className="text-xs text-text-secondary">
                        Monthly budget
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm text-text-primary">
                        {department.stats.totalAPICallsThisMonth.toLocaleString()}
                      </div>
                      <div className="text-xs text-text-secondary">
                        {formatCurrency(department.stats.totalCostThisMonth)} spent
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className={cn(
                        "inline-flex rounded-full px-2 text-xs font-semibold leading-5",
                        department.status === 'active' 
                          ? "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200"
                          : department.status === 'inactive'
                          ? "bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200"
                          : "bg-gray-100 text-gray-800 dark:bg-gray-900 dark:text-gray-200"
                      )}>
                        {department.status}
                      </span>
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap text-right text-sm font-medium">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          onClick={() => handleEditDepartment(department)}
                          className="p-2 text-text-secondary hover:text-primary hover:bg-surface-hover rounded-lg transition-colors"
                          title="Edit department"
                        >
                          <Edit className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => handleAssignUsers(department)}
                          className="p-2 text-text-secondary hover:text-primary hover:bg-surface-hover rounded-lg transition-colors"
                          title="Assign users"
                        >
                          <UserPlus className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => handleDeleteDepartment(department)}
                          className="p-2 text-text-secondary hover:text-red-600 hover:bg-surface-hover rounded-lg transition-colors"
                          title="Delete department"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {pagination && pagination.totalPages > 1 && (
            <div className="flex items-center justify-between mt-6">
              <div className="text-sm text-text-secondary">
                Showing page {pagination.currentPage} of {pagination.totalPages} ({pagination.total} total)
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => setCurrentPage(currentPage - 1)}
                  disabled={!pagination.hasPrev}
                  className="px-4 py-2 text-sm border border-border-light rounded-lg hover:bg-surface-hover disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Previous
                </button>
                <button
                  onClick={() => setCurrentPage(currentPage + 1)}
                  disabled={!pagination.hasNext}
                  className="px-4 py-2 text-sm border border-border-light rounded-lg hover:bg-surface-hover disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Empty State */}
      {filteredDepartments.length === 0 && !loading && (
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center">
            <Users className="h-16 w-16 text-text-secondary mx-auto mb-4" />
            <h3 className="text-lg font-medium text-text-primary mb-2">
              {departments.length === 0 ? 'No departments found' : 'No matching departments'}
            </h3>
            <p className="text-text-secondary mb-4">
              {departments.length === 0 
                ? 'Get started by creating your first department' 
                : 'Try adjusting your search or filter criteria'
              }
            </p>
            {departments.length === 0 && (
              <button
                onClick={handleCreateDepartment}
                className="flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-white hover:bg-primary/90 mx-auto"
              >
                <Plus className="h-4 w-4" />
                Create Department
              </button>
            )}
          </div>
        </div>
      )}

      {/* Create Department Modal */}
      <CreateDepartmentModal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        onSubmit={handleCreateSubmit}
      />

      {/* Edit Department Modal */}
      <EditDepartmentModal
        isOpen={showEditModal}
        department={selectedDepartment}
        onClose={() => setShowEditModal(false)}
        onSubmit={handleEditSubmit}
      />

      {/* Assign Users Modal */}
      <AssignUsersModal
        isOpen={showAssignUsersModal}
        department={selectedDepartment}
        onClose={() => setShowAssignUsersModal(false)}
        onSubmit={handleAssignUsersSubmit}
      />
    </div>
  );
}