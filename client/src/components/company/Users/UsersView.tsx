import { useState, useEffect } from 'react';
// Using Extension Labs' standard HTML elements with CSS classes
import { cn } from '~/utils';
import { useAuthContext, useLocalize } from '~/hooks';
import { Search, Filter, Download, UserPlus, Eye, Edit, Users, Activity } from 'lucide-react';
import { useExtensionLabsAPI } from '~/hooks/useUniversityAuth';
import { useToastContext } from '@librechat/client';
import UserEditModal from './UserEditModal';
import { X } from 'lucide-react';

interface User {
  _id: string;
  name: string;
  email: string;
  role: 'employee' | 'manager' | 'c_level' | 'admin';
  businessUnit: string;
  department?: string; // Backward compatibility
  status: 'active' | 'inactive' | 'suspended';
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
}

export default function UsersView() {
  const localize = useLocalize();
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [showEditModal, setShowEditModal] = useState(false);
  const [viewingUser, setViewingUser] = useState<User | null>(null);
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [showAddUserModal, setShowAddUserModal] = useState(false);
  const [searchSuggestions, setSearchSuggestions] = useState<string[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [totalUsers, setTotalUsers] = useState(0);
  
  const { token } = useAuthContext();
  const { apiCall, isReady, authState } = useExtensionLabsAPI();
  const { showToast } = useToastContext();

  useEffect(() => {
    if (isReady) {
      fetchUsers();
    }
  }, [isReady]);

  useEffect(() => {
    if (!isReady) return;

    // Debounce search to avoid too many API calls
    const timeoutId = setTimeout(() => {
      fetchUsers();
    }, 500);

    return () => clearTimeout(timeoutId);
  }, [searchTerm, isReady]);

  const fetchUsers = async () => {
    try {
      setLoading(true);
      
      if (!token) {
        console.error('Authentication token not found');
        return;
      }
      
      const queryParams = new URLSearchParams({
        page: '1',
        limit: '1000', // Request all users on single page
        ...(searchTerm && { search: searchTerm })
      });
      
      const response = await fetch(`/api/enterprise/admin/users?${queryParams}&_t=${Date.now()}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Cache-Control': 'no-cache, no-store, must-revalidate',
          'Pragma': 'no-cache',
          'Expires': '0'
        }
      });
      
      if (!response.ok) {
        const errorText = await response.text();
        console.error(`Server error ${response.status}:`, errorText);
        if (response.status === 401) {
          console.error('Unauthorized access. Admin privileges required.');
        } else if (response.status === 403) {
          console.error('Forbidden. Insufficient permissions.');
        } else if (response.status === 400) {
          console.error('Validation error - check query parameters');
        }
        throw new Error('Failed to fetch users data');
      }
      
      let result;
      try {
        result = await response.json();
      } catch (parseError) {
        const responseText = await response.text();
        console.error('JSON parse error. Response was:', responseText.substring(0, 200));
        throw new Error('Server returned invalid response. Expected JSON but got HTML.');
      }
      
      if (result.success && result.data?.users) {
        setUsers(result.data.users);
        if (result.data.pagination) {
          setTotalUsers(result.data.pagination.total);
        }
      } else {
        throw new Error(result.message || 'Failed to fetch users data');
      }
    } catch (error) {
      console.error('Failed to fetch users:', error);
      showToast({
        message: `Failed to load users: ${error.message}`,
        status: 'error'
      });
      
      // No fallback data - use real database users only
    } finally {
      setLoading(false);
    }
  };

  const filteredUsers = users.filter(user => {
    const term = searchTerm.toLowerCase();
    return (
      (user.name || '').toLowerCase().includes(term) ||
      (user.email || '').toLowerCase().includes(term) ||
      (user.businessUnit || user.department || '').toLowerCase().includes(term) ||
      (user.role || '').toLowerCase().includes(term) ||
      (user.email || '').split('@')[1]?.toLowerCase().includes(term) ||
      (term.startsWith('@') && (user.email || '').toLowerCase().includes(term.slice(1)))
    );
  });

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 2,
      maximumFractionDigits: 4
    }).format(amount);
  };

  const formatNumber = (num: number) => {
    return new Intl.NumberFormat('en-US').format(num);
  };

  const getRoleBadgeColor = (role: string) => {
    switch (role) {
      case 'admin': return 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200';
      case 'c_level': return 'bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-200';
      case 'manager': return 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200';
      case 'employee': return 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200';
      // Backward compatibility
      case 'faculty': return 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200';
      case 'student': return 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200';
      default: return 'bg-gray-100 text-gray-800 dark:bg-gray-900 dark:text-gray-200';
    }
  };

  const handleEditUser = (user: User) => {
    setEditingUser(user);
    setShowEditModal(true);
  };

  const handleViewUser = (user: User) => {
    setViewingUser(user);
    setShowDetailModal(true);
  };

  const handleCloseEditModal = () => {
    setEditingUser(null);
    setShowEditModal(false);
  };

  const handleCloseDetailModal = () => {
    setViewingUser(null);
    setShowDetailModal(false);
  };

  const handleAddUser = () => {
    showToast({ message: 'Add user form opening...', status: 'info' });
    setShowAddUserModal(true);
  };

  const handleExportUsers = async () => {
    try {
      if (!token) {
        showToast({ message: 'Authentication required', status: 'error' });
        return;
      }

      const response = await fetch('/api/enterprise/admin/users/export?format=xlsx', {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });

      if (!response.ok) {
        throw new Error('Failed to export user data');
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `users-export-${new Date().toISOString().split('T')[0]}.xlsx`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);

      showToast({ message: 'User data exported to Excel successfully', status: 'success' });
    } catch (error) {
      showToast({ message: `Export failed: ${error.message}`, status: 'error' });
    }
  };

  const updateSearchSuggestions = (term: string) => {
    if (!term.trim()) {
      setSearchSuggestions([]);
      setShowSuggestions(false);
      return;
    }

    const suggestions = new Set<string>();
    
    users.forEach(user => {
      // Add name matches
      if (user.name.toLowerCase().includes(term.toLowerCase())) {
        suggestions.add(user.name);
      }
      // Add business unit matches
      if ((user.businessUnit || user.department || '').toLowerCase().includes(term.toLowerCase())) {
        suggestions.add(user.businessUnit || user.department || '');
      }
      // Add role matches
      if (user.role.toLowerCase().includes(term.toLowerCase())) {
        suggestions.add(user.role);
      }
      // Add email domain matches
      const emailDomain = user.email.split('@')[1];
      if (emailDomain && emailDomain.toLowerCase().includes(term.toLowerCase())) {
        suggestions.add(`@${emailDomain}`);
      }
    });

    setSearchSuggestions(Array.from(suggestions).slice(0, 5));
    setShowSuggestions(suggestions.size > 0);
  };

  const handleSaveUser = async (updatedUserData: Partial<User>) => {
    if (!editingUser) return;

    try {
      if (!token) {
        throw new Error('Authentication token not found');
      }

      // Split data into basic user fields and quota fields
      const basicData: any = {};
      const quotaData: any = {};

      // Basic user fields (handled by /users/:userId endpoint)
      if (updatedUserData.role !== undefined) basicData.role = updatedUserData.role;
      if (updatedUserData.businessUnit !== undefined) basicData.businessUnit = updatedUserData.businessUnit;
      if (updatedUserData.status !== undefined) basicData.status = updatedUserData.status;

      // Quota fields (handled by /users/:userId/quota endpoint)
      if (updatedUserData.monthlyBudget !== undefined) quotaData.monthlyBudget = updatedUserData.monthlyBudget;
      if (updatedUserData.dailyTokenLimit !== undefined) quotaData.dailyTokenLimit = updatedUserData.dailyTokenLimit;
      if (updatedUserData.unlimitedAccess !== undefined) quotaData.unlimitedAccess = updatedUserData.unlimitedAccess;

      // Update basic user data if there are any basic fields to update
      if (Object.keys(basicData).length > 0) {
        const response = await fetch(`/api/enterprise/admin/users/${editingUser._id}`, {
          method: 'PUT',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(basicData)
        });

        if (!response.ok) {
          if (response.status === 401) {
            throw new Error('Unauthorized access. Admin privileges required.');
          } else if (response.status === 403) {
            throw new Error('Forbidden. Insufficient permissions.');
          } else if (response.status === 404) {
            throw new Error('User not found.');
          } else {
            throw new Error(`Server error: ${response.status}`);
          }
        }

        let result;
        try {
          result = await response.json();
        } catch (parseError) {
          const responseText = await response.text();
          console.error('JSON parse error during user update. Response was:', responseText.substring(0, 200));
          throw new Error('Server returned invalid response during user update. Expected JSON but got HTML.');
        }

        if (!result.success) {
          throw new Error(result.message || 'Failed to update user basic data');
        }
      }

      // Update quota data if there are any quota fields to update
      if (Object.keys(quotaData).length > 0) {
        const quotaResponse = await fetch(`/api/enterprise/admin/users/${editingUser._id}/quota`, {
          method: 'PUT',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(quotaData)
        });

        if (!quotaResponse.ok) {
          if (quotaResponse.status === 401) {
            throw new Error('Unauthorized access. Admin privileges required.');
          } else if (quotaResponse.status === 403) {
            throw new Error('Forbidden. Insufficient permissions.');
          } else if (quotaResponse.status === 404) {
            throw new Error('User not found.');
          } else {
            throw new Error(`Server error during quota update: ${quotaResponse.status}`);
          }
        }

        let quotaResult;
        try {
          quotaResult = await quotaResponse.json();
        } catch (parseError) {
          const responseText = await quotaResponse.text();
          console.error('JSON parse error during quota update. Response was:', responseText.substring(0, 200));
          throw new Error('Server returned invalid response during quota update. Expected JSON but got HTML.');
        }

        if (!quotaResult.success) {
          throw new Error(quotaResult.message || 'Failed to update user quota');
        }
      }

      // Both updates successful - refresh users list
      await fetchUsers();
      showToast({
        message: 'User updated successfully',
        status: 'success'
      });
      setEditingUser(null);
      setShowEditModal(false);
    } catch (error) {
      console.error('Error updating user:', error);
      showToast({
        message: `Failed to update user: ${error.message}`,
        status: 'error'
      });
      throw error; // Re-throw so the modal can handle the error display
    }
  };

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-background to-muted/20">
      <div className="h-full overflow-y-auto p-6">
        <div className="mb-6">
          <h1 className="text-2xl font-semibold text-text-primary">{localize('com_ui_user_management')}</h1>
          <p className="text-text-secondary">{localize('com_ui_manage_users_roles')}</p>
        </div>

      {/* Controls */}
      <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-1 items-center gap-4">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-secondary" />
            <input
              type="text"
              placeholder={localize('com_ui_search_by_name')}
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                updateSearchSuggestions(e.target.value);
              }}
              onFocus={() => updateSearchSuggestions(searchTerm)}
              onBlur={() => setTimeout(() => setShowSuggestions(false), 200)}
              className="w-full rounded-lg border border-border-light bg-surface-primary pl-10 pr-4 py-2 text-text-primary placeholder-text-secondary focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
            />
            {showSuggestions && searchSuggestions.length > 0 && (
              <div className="absolute top-full left-0 right-0 mt-1 bg-surface-primary border border-border-light rounded-lg shadow-lg z-10 max-h-48 overflow-y-auto">
                {searchSuggestions.map((suggestion, index) => (
                  <button
                    key={index}
                    onClick={() => {
                      setSearchTerm(suggestion);
                      setShowSuggestions(false);
                    }}
                    className="w-full text-left px-4 py-2 hover:bg-surface-hover text-text-primary text-sm border-b border-border-light last:border-b-0"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            )}
          </div>
          <button
            onClick={() => showToast({ message: 'Advanced filters coming soon!', status: 'info' })}
            className="flex items-center gap-2 rounded-lg border border-border-light bg-surface-primary px-4 py-2 text-text-primary hover:bg-surface-hover shadow-sm hover:shadow-md transition-all duration-200"
          >
            <Filter className="h-4 w-4" />
            {localize('com_ui_filter')}
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleExportUsers}
            className="flex items-center gap-2 rounded-lg border border-border-light bg-surface-primary px-4 py-2 text-text-primary hover:bg-surface-hover shadow-sm hover:shadow-md transition-all duration-200"
          >
            <Download className="h-4 w-4" />
            {localize('com_ui_export')}
          </button>
          <button
            onClick={handleAddUser}
            className="flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-primary-foreground hover:bg-primary/90 shadow-sm hover:shadow-md transition-all duration-200"
          >
            <UserPlus className="h-4 w-4" />
            {localize('com_ui_add_user')}
          </button>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="mb-6 grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="relative overflow-hidden border-0 bg-gradient-to-br from-gray-50/80 to-gray-100/40 dark:from-gray-800/80 dark:to-gray-900/40 rounded-lg shadow-sm hover:shadow-lg hover:scale-[1.02] transition-all duration-300 group">
          <div className="absolute inset-0 bg-gradient-to-br from-gray-500/5 to-transparent" />
          <div className="relative p-6">
            <div className="flex items-center justify-between mb-3">
              <div className="text-sm font-semibold text-gray-700/80 dark:text-gray-300/80 uppercase tracking-wider">
                {localize('com_ui_total_users')}
              </div>
              <div className="p-2 bg-gray-500/10 dark:bg-gray-400/10 rounded-full group-hover:bg-gray-500/20 transition-colors duration-200">
                <Users className="h-4 w-4 text-gray-600 dark:text-gray-400" />
              </div>
            </div>
            <div className="text-3xl font-bold text-gray-900 dark:text-white">{formatNumber(totalUsers || users.length)}</div>
          </div>
        </div>
        <div className="relative overflow-hidden border-0 bg-gradient-to-br from-gray-50/80 to-gray-100/40 dark:from-gray-800/80 dark:to-gray-900/40 rounded-lg shadow-sm hover:shadow-lg hover:scale-[1.02] transition-all duration-300 group">
          <div className="absolute inset-0 bg-gradient-to-br from-gray-500/5 to-transparent" />
          <div className="relative p-6">
            <div className="flex items-center justify-between mb-3">
              <div className="text-sm font-semibold text-gray-700/80 dark:text-gray-300/80 uppercase tracking-wider">
                {localize('com_ui_active_users')}
              </div>
              <div className="p-2 bg-green-500/10 dark:bg-green-400/10 rounded-full group-hover:bg-green-500/20 transition-colors duration-200">
                <Activity className="h-4 w-4 text-green-600 dark:text-green-400" />
              </div>
            </div>
            <div className="text-3xl font-bold text-gray-900 dark:text-white">
              {formatNumber(users.filter(u => (u.status || '') === 'active').length)}
            </div>
          </div>
        </div>
        <div className="relative overflow-hidden border-0 bg-gradient-to-br from-gray-50/80 to-gray-100/40 dark:from-gray-800/80 dark:to-gray-900/40 rounded-lg shadow-sm hover:shadow-lg hover:scale-[1.02] transition-all duration-300 group">
          <div className="absolute inset-0 bg-gradient-to-br from-gray-500/5 to-transparent" />
          <div className="relative p-6">
            <div className="flex items-center justify-between mb-3">
              <div className="text-sm font-semibold text-gray-700/80 dark:text-gray-300/80 uppercase tracking-wider">
                {localize('com_ui_managers')}
              </div>
              <div className="p-2 bg-blue-500/10 dark:bg-blue-400/10 rounded-full group-hover:bg-blue-500/20 transition-colors duration-200">
                <Users className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              </div>
            </div>
            <div className="text-3xl font-bold text-gray-900 dark:text-white">
              {formatNumber(users.filter(u => (u.role || '') === 'manager' || (u.role as any) === 'faculty').length)}
            </div>
          </div>
        </div>
        <div className="relative overflow-hidden border-0 bg-gradient-to-br from-gray-50/80 to-gray-100/40 dark:from-gray-800/80 dark:to-gray-900/40 rounded-lg shadow-sm hover:shadow-lg hover:scale-[1.02] transition-all duration-300 group">
          <div className="absolute inset-0 bg-gradient-to-br from-gray-500/5 to-transparent" />
          <div className="relative p-6">
            <div className="flex items-center justify-between mb-3">
              <div className="text-sm font-semibold text-gray-700/80 dark:text-gray-300/80 uppercase tracking-wider">
                {localize('com_ui_employees')}
              </div>
              <div className="p-2 bg-purple-500/10 dark:bg-purple-400/10 rounded-full group-hover:bg-purple-500/20 transition-colors duration-200">
                <Users className="h-4 w-4 text-purple-600 dark:text-purple-400" />
              </div>
            </div>
            <div className="text-3xl font-bold text-gray-900 dark:text-white">
              {formatNumber(users.filter(u => (u.role || '') === 'employee' || (u.role as any) === 'student').length)}
            </div>
          </div>
        </div>
      </div>

      {/* Users Table */}
      <div className="border-0 bg-gradient-to-br from-background to-muted/10 rounded-lg shadow-sm hover:shadow-md transition-shadow duration-200">
        <div className="p-6 pb-3">
          <div className="flex items-center space-x-2 mb-4">
            <div className="p-2 bg-gray-100 dark:bg-gray-800 rounded-lg">
              <Users className="h-5 w-5 text-gray-600 dark:text-gray-400" />
            </div>
            <div>
              <h3 className="text-lg font-semibold text-text-primary">
                Users ({formatNumber(filteredUsers.length)})
              </h3>
            </div>
          </div>
        </div>
        <div className="px-4 pb-4">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-border-light">
                  <th className="text-left py-3 px-4 text-text-secondary font-medium">{localize('com_ui_user_column')}</th>
                  <th className="text-left py-3 px-4 text-text-secondary font-medium">{localize('com_ui_role')}</th>
                  <th className="text-left py-3 px-4 text-text-secondary font-medium">{localize('com_ui_business_unit')}</th>
                  <th className="text-left py-3 px-4 text-text-secondary font-medium">{localize('com_ui_usage')}</th>
                  <th className="text-left py-3 px-4 text-text-secondary font-medium">{localize('com_ui_budget_column')}</th>
                  <th className="text-left py-3 px-4 text-text-secondary font-medium">{localize('com_ui_actions')}</th>
                </tr>
              </thead>
              <tbody>
                {filteredUsers.map((user) => {
                  const quota = user.quota || {};
                  const usagePercent = (quota.monthlyBudget || 0) > 0 ? 
                    ((quota.currentSpent || 0) / (quota.monthlyBudget || 0)) * 100 : 0;
                  const isOverBudget = usagePercent > 100;
                  const isNearLimit = usagePercent > 80;

                  return (
                    <tr key={user._id} className="border-b border-border-light/50 hover:bg-surface-hover">
                      <td className="py-3 px-4">
                        <div>
                          <div className="font-medium text-text-primary">{user.name || 'N/A'}</div>
                          <div className="text-sm text-text-secondary">{user.email || 'N/A'}</div>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${getRoleBadgeColor(user.role || 'user')}`}>
                          {user.role || 'user'}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-sm text-text-primary">{user.businessUnit || user.department || localize('com_ui_unassigned')}</div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-sm">
                          <div className="text-text-primary">{formatNumber((user.stats || {}).totalRequests || 0)} {localize('com_ui_requests')}</div>
                          <div className="text-text-secondary">{formatNumber((quota.tokensUsed || 0))} {localize('com_ui_tokens')}</div>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-sm">
                          <div className={`font-medium ${isOverBudget ? 'text-red-600' : isNearLimit ? 'text-yellow-600' : 'text-text-primary'}`}>
                            {formatCurrency(quota.currentSpent || 0)} / {formatCurrency(quota.monthlyBudget || 0)}
                          </div>
                          <div className="w-16 bg-gray-200 rounded-full h-1 mt-1">
                            <div 
                              className={`h-1 rounded-full ${isOverBudget ? 'bg-red-500' : isNearLimit ? 'bg-yellow-500' : 'bg-green-500'}`}
                              style={{ width: `${Math.min(usagePercent, 100)}%` }}
                            />
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => handleViewUser(user)}
                            className="p-1 rounded text-text-secondary hover:text-text-primary hover:bg-surface-hover"
                            title={localize('com_ui_view_details')}
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => handleEditUser(user)}
                            className="p-1 rounded text-text-secondary hover:text-text-primary hover:bg-surface-hover"
                            title={localize('com_ui_edit_user')}
                          >
                            <Edit className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* User count display */}
        <div className="px-4 py-3 border-t border-border-light">
          <div className="text-sm text-text-secondary">
            {localize('com_ui_showing_all_users', { count: (totalUsers || users.length).toString() })}
          </div>
        </div>
      </div>

      {/* Edit User Modal */}
      {editingUser && (
        <UserEditModal
          user={editingUser}
          isOpen={showEditModal}
          onClose={handleCloseEditModal}
          onSave={handleSaveUser}
        />
      )}

      {/* User Detail Modal */}
      {viewingUser && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-surface-primary border border-border-light rounded-lg w-full max-w-4xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between p-6 border-b border-border-light">
              <div>
                <h3 className="text-lg font-semibold text-text-primary">{localize('com_ui_user_details')}</h3>
                <p className="text-sm text-text-secondary">{viewingUser.name} ({viewingUser.email})</p>
              </div>
              <button
                onClick={handleCloseDetailModal}
                className="p-2 rounded-lg text-text-secondary hover:text-text-primary hover:bg-surface-hover"
              >
                <Eye className="h-5 w-5" />
              </button>
            </div>
            <div className="p-6 space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-4">
                  <h4 className="font-medium text-text-primary">{localize('com_ui_basic_information')}</h4>
                  <div className="space-y-2">
                    <div><span className="text-text-secondary">{localize('com_ui_name')}:</span> <span className="text-text-primary">{viewingUser?.name || 'N/A'}</span></div>
                    <div><span className="text-text-secondary">{localize('com_ui_email')}:</span> <span className="text-text-primary">{viewingUser?.email || 'N/A'}</span></div>
                    <div><span className="text-text-secondary">{localize('com_ui_role')}:</span> <span className={`px-2 py-1 rounded text-xs ${getRoleBadgeColor(viewingUser?.role || 'user')}`}>{viewingUser?.role || 'user'}</span></div>
                    <div><span className="text-text-secondary">{localize('com_ui_business_unit')}:</span> <span className="text-text-primary">{viewingUser?.businessUnit || viewingUser?.department || localize('com_ui_unassigned')}</span></div>
                    <div><span className="text-text-secondary">{localize('com_ui_status')}:</span> <span className="text-text-primary">{viewingUser?.status || 'active'}</span></div>
                  </div>
                </div>
                <div className="space-y-4">
                  <h4 className="font-medium text-text-primary">{localize('com_ui_usage_statistics')}</h4>
                  <div className="space-y-2">
                    <div><span className="text-text-secondary">{localize('com_ui_total_requests')}:</span> <span className="text-text-primary">{formatNumber((viewingUser?.stats || {}).totalRequests || 0)}</span></div>
                    <div><span className="text-text-secondary">{localize('com_ui_total_cost_label')}:</span> <span className="text-text-primary">{formatCurrency((viewingUser?.stats || {}).totalCost || 0)}</span></div>
                    <div><span className="text-text-secondary">{localize('com_ui_tokens_used')}:</span> <span className="text-text-primary">{formatNumber((viewingUser?.quota || {}).tokensUsed || 0)}</span></div>
                    <div><span className="text-text-secondary">{localize('com_ui_last_active')}:</span> <span className="text-text-primary">{(viewingUser?.stats || {}).lastActive ? new Date((viewingUser.stats || {}).lastActive).toLocaleDateString() : 'N/A'}</span></div>
                  </div>
                </div>
              </div>
              <div className="space-y-4">
                <h4 className="font-medium text-text-primary">{localize('com_ui_quota_information')}</h4>
                <div className="grid grid-cols-2 gap-4">
                  <div className="bg-surface-hover rounded-lg p-4">
                    <div className="text-lg font-semibold text-text-primary">{formatCurrency((viewingUser?.quota || {}).monthlyBudget || 0)}</div>
                    <div className="text-xs text-text-secondary">{localize('com_ui_monthly_budget')}</div>
                  </div>
                  <div className="bg-surface-hover rounded-lg p-4">
                    <div className="text-lg font-semibold text-text-primary">{formatNumber((viewingUser?.quota || {}).dailyTokenLimit || 0)}</div>
                    <div className="text-xs text-text-secondary">{localize('com_ui_daily_token_limit')}</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add User Modal */}
      {showAddUserModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-surface-primary border border-border-light rounded-lg w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between p-6 border-b border-border-light">
              <div>
                <h3 className="text-lg font-semibold text-text-primary">{localize('com_ui_add_new_user')}</h3>
                <p className="text-sm text-text-secondary">{localize('com_ui_create_user_account')}</p>
              </div>
              <button
                onClick={() => setShowAddUserModal(false)}
                className="p-2 rounded-lg text-text-secondary hover:text-text-primary hover:bg-surface-hover"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-6">
              <form className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-text-primary mb-2">{localize('com_ui_full_name')}</label>
                    <input type="text" className="w-full rounded-lg border border-border-light bg-surface-primary px-3 py-2 text-text-primary" placeholder="John Doe" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-text-primary mb-2">{localize('com_ui_email')}</label>
                    <input type="email" className="w-full rounded-lg border border-border-light bg-surface-primary px-3 py-2 text-text-primary" placeholder="user@extensionlabs.edu" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-text-primary mb-2">{localize('com_ui_role')}</label>
                    <select className="w-full rounded-lg border border-border-light bg-surface-primary px-3 py-2 text-text-primary">
                      <option value="student">Student</option>
                      <option value="faculty">Faculty</option>
                      <option value="admin">Administrator</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-text-primary mb-2">Department</label>
                    <select className="w-full rounded-lg border border-border-light bg-surface-primary px-3 py-2 text-text-primary">
                      <option value="Computer Science">Computer Science</option>
                      <option value="Mathematics">Mathematics</option>
                      <option value="Physics">Physics</option>
                      <option value="Engineering">Engineering</option>
                      <option value="Business">Business</option>
                    </select>
                  </div>
                </div>
                <div className="flex justify-end gap-3 pt-4">
                  <button type="button" onClick={() => setShowAddUserModal(false)} className="px-4 py-2 text-text-secondary hover:text-text-primary">Cancel</button>
                  <button type="button" onClick={() => { showToast({ message: 'User creation functionality coming soon!', status: 'info' }); setShowAddUserModal(false); }} className="px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90">Create User</button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
      </div>
    </div>
  );
}