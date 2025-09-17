import { useState, useEffect } from 'react';
import { 
  X, 
  Save, 
  Users, 
  Search,
  UserPlus,
  UserMinus,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';
import { cn } from '~/utils';
import { useToastContext } from '@librechat/client';
import { useAuthContext } from '~/hooks';

interface User {
  _id: string;
  name: string;
  email: string;
  role: string;
  department?: string;
  createdAt: string;
  lastLoginIP?: string;
  suggestedDepartment?: {
    id: string;
    name: string;
  } | null;
}

interface Department {
  _id: string;
  name: string;
  code: string;
}

interface AssignUsersModalProps {
  isOpen: boolean;
  department: Department | null;
  onClose: () => void;
  onSubmit: () => void;
}

export default function AssignUsersModal({ isOpen, department, onClose, onSubmit }: AssignUsersModalProps) {
  const { showToast } = useToastContext();
  const { token } = useAuthContext();
  
  const [unassignedUsers, setUnassignedUsers] = useState<User[]>([]);
  const [departmentUsers, setDepartmentUsers] = useState<User[]>([]);
  const [selectedUsers, setSelectedUsers] = useState<Set<string>>(new Set());
  const [usersToUnassign, setUsersToUnassign] = useState<Set<string>>(new Set());
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(false);

  // Fetch users when modal opens
  useEffect(() => {
    if (isOpen && department) {
      fetchUsers();
    } else {
      // Reset state when modal closes
      setUnassignedUsers([]);
      setDepartmentUsers([]);
      setSelectedUsers(new Set());
      setUsersToUnassign(new Set());
      setSearchTerm('');
    }
  }, [isOpen, department]);

  const fetchUsers = async () => {
    if (!department) return;
    
    setFetching(true);
    try {
      // Fetch unassigned users and department details in parallel
      const [unassignedResponse, departmentResponse] = await Promise.all([
        fetch('/api/university/departments/system/unassigned-users?limit=100', {
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          },
          credentials: 'include'
        }),
        fetch(`/api/university/departments/${department._id}`, {
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          },
          credentials: 'include'
        })
      ]);

      if (unassignedResponse.ok && departmentResponse.ok) {
        const [unassignedData, departmentData] = await Promise.all([
          unassignedResponse.json(),
          departmentResponse.json()
        ]);

        setUnassignedUsers(unassignedData.users || []);
        setDepartmentUsers(departmentData.users || []);
      } else {
        showToast({
          message: 'Failed to load user data',
          status: 'error',
          duration: 5000
        });
      }
    } catch (error) {
      console.error('Error fetching users:', error);
      showToast({
        message: 'Failed to load user data',
        status: 'error',
        duration: 5000
      });
    } finally {
      setFetching(false);
    }
  };

  const filteredUnassignedUsers = unassignedUsers.filter(user =>
    user.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    user.email?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const filteredDepartmentUsers = departmentUsers.filter(user =>
    user.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    user.email?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const handleUserSelect = (userId: string) => {
    const newSelected = new Set(selectedUsers);
    if (newSelected.has(userId)) {
      newSelected.delete(userId);
    } else {
      newSelected.add(userId);
    }
    setSelectedUsers(newSelected);
  };

  const handleUserUnassign = (userId: string) => {
    const newUnassigned = new Set(usersToUnassign);
    if (newUnassigned.has(userId)) {
      newUnassigned.delete(userId);
    } else {
      newUnassigned.add(userId);
    }
    setUsersToUnassign(newUnassigned);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!department) return;

    if (selectedUsers.size === 0 && usersToUnassign.size === 0) {
      showToast({
        message: 'No changes to apply',
        status: 'info',
        duration: 3000
      });
      return;
    }
    
    setLoading(true);
    try {
      const promises = [];

      // Assign selected users to department
      if (selectedUsers.size > 0) {
        promises.push(
          fetch(`/api/university/departments/${department._id}/assign-users`, {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${token}`,
              'Content-Type': 'application/json'
            },
            credentials: 'include',
            body: JSON.stringify({
              userIds: Array.from(selectedUsers)
            })
          })
        );
      }

      // Unassign users (assign them to no department - we'll need to handle this)
      if (usersToUnassign.size > 0) {
        // We need to remove department assignment for these users
        // Since there's no specific endpoint for unassignment, we'll update users directly
        promises.push(
          Promise.all(Array.from(usersToUnassign).map(userId =>
            fetch(`/api/user/${userId}`, {
              method: 'PUT',
              headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
              },
              credentials: 'include',
              body: JSON.stringify({
                department: null
              })
            })
          ))
        );
      }

      const results = await Promise.all(promises);
      
      // Check if all requests were successful
      const allSuccessful = results.every(result => {
        if (Array.isArray(result)) {
          // This is the unassignment results array
          return result.every(r => r.ok);
        }
        return result.ok;
      });

      if (allSuccessful) {
        const assignedCount = selectedUsers.size;
        const unassignedCount = usersToUnassign.size;
        
        let message = '';
        if (assignedCount > 0 && unassignedCount > 0) {
          message = `Successfully assigned ${assignedCount} users to ${department.name} and unassigned ${unassignedCount} users`;
        } else if (assignedCount > 0) {
          message = `Successfully assigned ${assignedCount} users to ${department.name}`;
        } else if (unassignedCount > 0) {
          message = `Successfully unassigned ${unassignedCount} users from ${department.name}`;
        }

        showToast({
          message,
          status: 'success',
          duration: 5000
        });
        
        onSubmit(); // Refresh parent data
        onClose();
      } else {
        showToast({
          message: 'Some user assignments failed. Please try again.',
          status: 'error',
          duration: 7000
        });
      }
    } catch (error) {
      console.error('Error updating user assignments:', error);
      showToast({
        message: 'Failed to update user assignments',
        status: 'error',
        duration: 7000
      });
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen || !department) return null;

  return (
    <div className="fixed inset-0 z-50 bg-surface-primary">
      <div className="h-full w-full flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-border-light">
          <div className="flex items-center gap-3">
            <Users className="h-6 w-6 text-primary" />
            <div>
              <h2 className="text-xl font-semibold text-text-primary">
                Assign Users to {department.name}
              </h2>
              <p className="text-sm text-text-secondary">
                Select users to assign or unassign from this department
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 hover:bg-surface-hover rounded-lg text-text-secondary hover:text-text-primary"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Search */}
        <div className="p-6 border-b border-border-light">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-secondary" />
            <input
              type="text"
              placeholder="Search users by name or email..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full rounded-lg border border-border-light bg-surface-primary pl-10 pr-4 py-2 text-text-primary placeholder-text-secondary focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-hidden">
          {fetching ? (
            <div className="flex h-full items-center justify-center">
              <div className="text-center">
                <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent mx-auto mb-4" />
                <p className="text-text-secondary">Loading users...</p>
              </div>
            </div>
          ) : (
            <div className="h-full grid grid-cols-1 lg:grid-cols-2 divide-x divide-border-light">
              
              {/* Unassigned Users */}
              <div className="flex flex-col">
                <div className="p-4 bg-surface-secondary border-b border-border-light">
                  <h3 className="font-medium text-text-primary flex items-center gap-2">
                    <UserPlus className="h-4 w-4 text-green-600" />
                    Available Users ({filteredUnassignedUsers.length})
                  </h3>
                  <p className="text-sm text-text-secondary mt-1">
                    Select users to assign to {department.name}
                  </p>
                </div>
                
                <div className="flex-1 overflow-y-auto p-4 space-y-2">
                  {filteredUnassignedUsers.length === 0 ? (
                    <div className="text-center py-8">
                      <Users className="h-12 w-12 text-text-secondary mx-auto mb-2" />
                      <p className="text-text-secondary">
                        {searchTerm ? 'No users match your search' : 'No unassigned users found'}
                      </p>
                    </div>
                  ) : (
                    filteredUnassignedUsers.map((user) => (
                      <div
                        key={user._id}
                        onClick={() => handleUserSelect(user._id)}
                        className={cn(
                          "p-3 border rounded-lg cursor-pointer transition-colors",
                          selectedUsers.has(user._id)
                            ? "border-primary bg-primary/10"
                            : "border-border-light hover:bg-surface-hover"
                        )}
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex-1">
                            <div className="flex items-center gap-2">
                              <h4 className="font-medium text-text-primary">{user.name}</h4>
                              {selectedUsers.has(user._id) && (
                                <CheckCircle2 className="h-4 w-4 text-primary" />
                              )}
                            </div>
                            <p className="text-sm text-text-secondary">{user.email}</p>
                            <div className="flex items-center gap-4 text-xs text-text-secondary mt-1">
                              <span className="capitalize">{user.role}</span>
                              {user.lastLoginIP && <span>Active</span>}
                            </div>
                            {user.suggestedDepartment?.name === department.name && (
                              <div className="flex items-center gap-1 text-xs text-green-600 mt-1">
                                <AlertCircle className="h-3 w-3" />
                                Suggested for this department
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Assigned Users */}
              <div className="flex flex-col">
                <div className="p-4 bg-surface-secondary border-b border-border-light">
                  <h3 className="font-medium text-text-primary flex items-center gap-2">
                    <UserMinus className="h-4 w-4 text-red-600" />
                    Current Users ({filteredDepartmentUsers.length})
                  </h3>
                  <p className="text-sm text-text-secondary mt-1">
                    Select users to unassign from {department.name}
                  </p>
                </div>
                
                <div className="flex-1 overflow-y-auto p-4 space-y-2">
                  {filteredDepartmentUsers.length === 0 ? (
                    <div className="text-center py-8">
                      <Users className="h-12 w-12 text-text-secondary mx-auto mb-2" />
                      <p className="text-text-secondary">
                        {searchTerm ? 'No users match your search' : 'No users assigned to this department'}
                      </p>
                    </div>
                  ) : (
                    filteredDepartmentUsers.map((user) => (
                      <div
                        key={user._id}
                        onClick={() => handleUserUnassign(user._id)}
                        className={cn(
                          "p-3 border rounded-lg cursor-pointer transition-colors",
                          usersToUnassign.has(user._id)
                            ? "border-red-500 bg-red-50 dark:bg-red-900/20"
                            : "border-border-light hover:bg-surface-hover"
                        )}
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex-1">
                            <div className="flex items-center gap-2">
                              <h4 className="font-medium text-text-primary">{user.name}</h4>
                              {usersToUnassign.has(user._id) && (
                                <UserMinus className="h-4 w-4 text-red-500" />
                              )}
                            </div>
                            <p className="text-sm text-text-secondary">{user.email}</p>
                            <div className="flex items-center gap-4 text-xs text-text-secondary mt-1">
                              <span className="capitalize">{user.role}</span>
                              {user.lastLoginIP && <span>Active</span>}
                            </div>
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex justify-between items-center p-6 border-t border-border-light bg-surface-secondary">
          <div className="text-sm text-text-secondary">
            {selectedUsers.size > 0 && (
              <span className="text-green-600 mr-4">
                {selectedUsers.size} to assign
              </span>
            )}
            {usersToUnassign.size > 0 && (
              <span className="text-red-600">
                {usersToUnassign.size} to unassign
              </span>
            )}
          </div>
          
          <div className="flex gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-text-secondary hover:text-text-primary hover:bg-surface-hover rounded-lg"
            >
              Cancel
            </button>
            <button
              onClick={handleSubmit}
              disabled={loading || (selectedUsers.size === 0 && usersToUnassign.size === 0)}
              className="flex items-center gap-2 px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? (
                <div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              {loading ? 'Updating...' : 'Apply Changes'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}