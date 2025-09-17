import { useState, useEffect } from 'react';
// Using Extension Labs' standard HTML elements with CSS classes
import { cn } from '~/utils';
import { useAuthContext } from '~/hooks';
import { Search, Filter, Download, UserPlus, Eye, Edit } from 'lucide-react';
import { useUniversityAPI } from '~/hooks/useUniversityAuth';
import { useToastContext } from '@librechat/client';
import UserEditModal from './UserEditModal';
import { X } from 'lucide-react';
import { Button } from '~/components/ui/button';
import { Input } from '~/components/ui/input';
import { Card, CardHeader, CardTitle, CardContent } from '~/components/ui/card';
import { Badge } from '~/components/ui/badge';

interface User {
  _id: string;
  name: string;
  email: string;
  role: 'student' | 'faculty' | 'admin';
  department: string;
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
  
  const { token } = useAuthContext();
  const { apiCall, isReady, authState } = useUniversityAPI();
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
        limit: '50',
        ...(searchTerm && { search: searchTerm })
      });
      
      const response = await fetch(`/api/university/admin/users?${queryParams}&_t=${Date.now()}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Cache-Control': 'no-cache, no-store, must-revalidate',
          'Pragma': 'no-cache',
          'Expires': '0'
        }
      });
      
      if (!response.ok) {
        if (response.status === 401) {
          console.error('Unauthorized access. Admin privileges required.');
        } else if (response.status === 403) {
          console.error('Forbidden. Insufficient permissions.');
        } else {
          console.error(`Server error: ${response.status}`);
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
      (user.name?.toLowerCase().includes(term) ?? false) ||
      (user.email?.toLowerCase().includes(term) ?? false) ||
      (user.department?.toLowerCase().includes(term) ?? false) ||
      (user.role?.toLowerCase().includes(term) ?? false) ||
      (user.email?.split('@')[1]?.toLowerCase().includes(term) ?? false) ||
      ((term.startsWith('@') && user.email?.toLowerCase().includes(term.slice(1))) ?? false)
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

      // Enhanced export with format parameter for Excel
      const response = await fetch('/api/university/admin/users/export?format=excel&section=university', {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });

      if (!response.ok) {
        throw new Error('Failed to export user data');
      }

      // Get filename from response headers or generate default
      const contentDisposition = response.headers.get('Content-Disposition');
      let filename = `University_Users_Export_${new Date().toISOString().split('T')[0]}.xlsx`;

      if (contentDisposition) {
        const filenameMatch = contentDisposition.match(/filename="?(.+?)"?$/);
        if (filenameMatch && filenameMatch[1]) {
          filename = filenameMatch[1];
        }
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);

      showToast({
        message: `User data exported successfully as Excel file: ${filename}`,
        status: 'success'
      });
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
      // Add department matches
      if (user.department.toLowerCase().includes(term.toLowerCase())) {
        suggestions.add(user.department);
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

      const response = await fetch(`/api/university/admin/users/${editingUser._id}`, {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(updatedUserData)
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
      
      if (result.success) {
        // Refresh users list after successful update
        await fetchUsers();
        showToast({
          message: 'User updated successfully',
          status: 'success'
        });
        setEditingUser(null);
        setShowEditModal(false);
      } else {
        throw new Error(result.message || 'Failed to update user');
      }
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
    <div className="h-full overflow-y-auto p-6">
      <div className="mb-6">
        <h1 className="text-2xl font-semibold text-text-primary">User Management</h1>
        <p className="text-text-secondary">Manage users, roles, and quotas</p>
      </div>

      {/* Controls */}
      <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-1 items-center gap-4">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-secondary" />
            <input
              type="text"
              placeholder="Search by name, email, department, or role..."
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
            className="flex items-center gap-2 rounded-lg border border-border-light bg-surface-primary px-4 py-2 text-text-primary hover:bg-surface-hover"
          >
            <Filter className="h-4 w-4" />
            Filter
          </button>
        </div>
        
        <div className="flex items-center gap-2">
          <button 
            onClick={handleExportUsers}
            className="flex items-center gap-2 rounded-lg border border-border-light bg-surface-primary px-4 py-2 text-text-primary hover:bg-surface-hover"
          >
            <Download className="h-4 w-4" />
            Export
          </button>
          <button 
            onClick={handleAddUser}
            className="flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-primary-foreground hover:bg-primary/90"
          >
            <UserPlus className="h-4 w-4" />
            Add User
          </button>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="mb-6 grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-surface-primary border border-border-light rounded-lg">
          <div className="p-4">
            <div className="text-2xl font-bold text-text-primary">{formatNumber(users.length)}</div>
            <p className="text-sm text-text-secondary">Total Users</p>
          </div>
        </div>
        <div className="bg-surface-primary border border-border-light rounded-lg">
          <div className="p-4">
            <div className="text-2xl font-bold text-text-primary">
              {formatNumber(users.filter(u => u.status === 'active').length)}
            </div>
            <p className="text-sm text-text-secondary">Active Users</p>
          </div>
        </div>
        <div className="bg-surface-primary border border-border-light rounded-lg">
          <div className="p-4">
            <div className="text-2xl font-bold text-text-primary">
              {formatNumber(users.filter(u => u.role === 'faculty').length)}
            </div>
            <p className="text-sm text-text-secondary">Faculty</p>
          </div>
        </div>
        <div className="bg-surface-primary border border-border-light rounded-lg">
          <div className="p-4">
            <div className="text-2xl font-bold text-text-primary">
              {formatNumber(users.filter(u => u.role === 'student').length)}
            </div>
            <p className="text-sm text-text-secondary">Students</p>
          </div>
        </div>
      </div>

      {/* Users Table */}
      <div className="bg-surface-primary border border-border-light rounded-lg">
        <div className="p-4 pb-2">
          <h3 className="text-text-primary font-medium">
            Users ({formatNumber(filteredUsers.length)})
          </h3>
        </div>
        <div className="px-4 pb-4">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-border-light">
                  <th className="text-left py-3 px-4 text-text-secondary font-medium">User</th>
                  <th className="text-left py-3 px-4 text-text-secondary font-medium">Role</th>
                  <th className="text-left py-3 px-4 text-text-secondary font-medium">Department</th>
                  <th className="text-left py-3 px-4 text-text-secondary font-medium">Usage</th>
                  <th className="text-left py-3 px-4 text-text-secondary font-medium">Budget</th>
                  <th className="text-left py-3 px-4 text-text-secondary font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredUsers.map((user) => {
                  const usagePercent = user.quota.monthlyBudget > 0 ? 
                    (user.quota.currentSpent / user.quota.monthlyBudget) * 100 : 0;
                  const isOverBudget = usagePercent > 100;
                  const isNearLimit = usagePercent > 80;

                  return (
                    <tr key={user._id} className="border-b border-border-light/50 hover:bg-surface-hover">
                      <td className="py-3 px-4">
                        <div>
                          <div className="font-medium text-text-primary">{user.name}</div>
                          <div className="text-sm text-text-secondary">{user.email}</div>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${getRoleBadgeColor(user.role)}`}>
                          {user.role}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-sm text-text-primary">{user.department}</div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-sm">
                          <div className="text-text-primary">{formatNumber(user.stats.totalRequests)} requests</div>
                          <div className="text-text-secondary">{formatNumber(user.quota.tokensUsed)} tokens</div>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-sm">
                          <div className={`font-medium ${isOverBudget ? 'text-red-600' : isNearLimit ? 'text-yellow-600' : 'text-text-primary'}`}>
                            {formatCurrency(user.quota.currentSpent)} / {formatCurrency(user.quota.monthlyBudget)}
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
                            title="View Details"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          <button 
                            onClick={() => handleEditUser(user)}
                            className="p-1 rounded text-text-secondary hover:text-text-primary hover:bg-surface-hover"
                            title="Edit User"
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
                <h3 className="text-lg font-semibold text-text-primary">User Details</h3>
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
                  <h4 className="font-medium text-text-primary">Basic Information</h4>
                  <div className="space-y-2">
                    <div><span className="text-text-secondary">Name:</span> <span className="text-text-primary">{viewingUser.name}</span></div>
                    <div><span className="text-text-secondary">Email:</span> <span className="text-text-primary">{viewingUser.email}</span></div>
                    <div><span className="text-text-secondary">Role:</span> <span className={`px-2 py-1 rounded text-xs ${getRoleBadgeColor(viewingUser.role)}`}>{viewingUser.role}</span></div>
                    <div><span className="text-text-secondary">Department:</span> <span className="text-text-primary">{viewingUser.department}</span></div>
                    <div><span className="text-text-secondary">Status:</span> <span className="text-text-primary">{viewingUser.status}</span></div>
                  </div>
                </div>
                <div className="space-y-4">
                  <h4 className="font-medium text-text-primary">Usage Statistics</h4>
                  <div className="space-y-2">
                    <div><span className="text-text-secondary">Total Requests:</span> <span className="text-text-primary">{formatNumber(viewingUser.stats.totalRequests)}</span></div>
                    <div><span className="text-text-secondary">Total Cost:</span> <span className="text-text-primary">{formatCurrency(viewingUser.stats.totalCost)}</span></div>
                    <div><span className="text-text-secondary">Tokens Used:</span> <span className="text-text-primary">{formatNumber(viewingUser.quota.tokensUsed)}</span></div>
                    <div><span className="text-text-secondary">Last Active:</span> <span className="text-text-primary">{new Date(viewingUser.stats.lastActive).toLocaleDateString()}</span></div>
                  </div>
                </div>
              </div>
              <div className="space-y-4">
                <h4 className="font-medium text-text-primary">Quota Information</h4>
                <div className="grid grid-cols-2 gap-4">
                  <div className="bg-surface-hover rounded-lg p-4">
                    <div className="text-lg font-semibold text-text-primary">{formatCurrency(viewingUser.quota.monthlyBudget)}</div>
                    <div className="text-xs text-text-secondary">Monthly Budget</div>
                  </div>
                  <div className="bg-surface-hover rounded-lg p-4">
                    <div className="text-lg font-semibold text-text-primary">{formatNumber(viewingUser.quota.dailyTokenLimit)}</div>
                    <div className="text-xs text-text-secondary">Daily Token Limit</div>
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
                <h3 className="text-lg font-semibold text-text-primary">Add New User</h3>
                <p className="text-sm text-text-secondary">Create a new university user account</p>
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
                    <label className="block text-sm font-medium text-text-primary mb-2">Full Name</label>
                    <input type="text" className="w-full rounded-lg border border-border-light bg-surface-primary px-3 py-2 text-text-primary" placeholder="John Doe" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-text-primary mb-2">Email</label>
                    <input type="email" className="w-full rounded-lg border border-border-light bg-surface-primary px-3 py-2 text-text-primary" placeholder="user@extensionlabs.edu" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-text-primary mb-2">Role</label>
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
  );
}