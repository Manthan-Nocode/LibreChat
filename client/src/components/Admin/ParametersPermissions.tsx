import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button, useToastContext } from '@librechat/client';
import { Settings2, User, Users, Shield } from 'lucide-react';
import { dataService } from '~/data-provider';
import { cn } from '~/utils';

interface UserPermission {
  _id: string;
  name: string;
  email: string;
  role: string;
  hasParametersAccess: boolean;
  canToggle: boolean;
}

export default function ParametersPermissions() {
  const { showToast } = useToastContext();
  const queryClient = useQueryClient();
  const [bulkTargetRole, setBulkTargetRole] = useState('');
  const [bulkEnabled, setBulkEnabled] = useState(false);

  // Fetch all users with their parameters permissions
  const { data: users, isLoading } = useQuery({
    queryKey: ['parametersPermissionsUsers'],
    queryFn: async () => {
      const response = await dataService.get('/university/parameters/permissions/users');
      return response.data.data;
    },
    retry: false
  });

  // Mutation to toggle individual user permissions
  const toggleUserMutation = useMutation({
    mutationFn: async ({ userId, enabled }: { userId: string; enabled: boolean }) => {
      const response = await dataService.put(`/university/parameters/permissions/toggle/${userId}`, {
        enabled
      });
      return response.data;
    },
    onSuccess: (data) => {
      showToast({
        message: data.message,
        status: 'success',
      });
      queryClient.invalidateQueries({ queryKey: ['parametersPermissionsUsers'] });
      queryClient.invalidateQueries({ queryKey: ['parametersPermissions'] });
    },
    onError: (error: any) => {
      showToast({
        message: error.response?.data?.message || 'Failed to update parameters permission',
        status: 'error',
      });
    },
  });

  // Mutation for bulk operations
  const bulkMutation = useMutation({
    mutationFn: async ({ targetRole, enabled }: { targetRole: string; enabled: boolean }) => {
      const response = await dataService.post('/university/parameters/permissions/bulk', {
        targetRole,
        enabled
      });
      return response.data;
    },
    onSuccess: (data) => {
      showToast({
        message: data.message,
        status: 'success',
      });
      queryClient.invalidateQueries({ queryKey: ['parametersPermissionsUsers'] });
      queryClient.invalidateQueries({ queryKey: ['parametersPermissions'] });
    },
    onError: (error: any) => {
      showToast({
        message: error.response?.data?.message || 'Failed to bulk update parameters permissions',
        status: 'error',
      });
    },
  });

  const handleToggleUser = (userId: string, currentAccess: boolean) => {
    toggleUserMutation.mutate({ userId, enabled: !currentAccess });
  };

  const handleBulkOperation = () => {
    if (!bulkTargetRole) {
      showToast({
        message: 'Please select a role for bulk operation',
        status: 'error',
      });
      return;
    }
    
    bulkMutation.mutate({ targetRole: bulkTargetRole, enabled: bulkEnabled });
  };

  const roleOptions = [
    { value: 'USER', label: 'Users' },
    { value: 'STUDENT', label: 'Students' },
    { value: 'INSTRUCTOR', label: 'Instructors' },
    { value: 'TA', label: 'Teaching Assistants' },
  ];

  if (isLoading) {
    return (
      <div className="flex items-center justify-center p-8">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2 mb-4">
        <Settings2 className="w-6 h-6" />
        <h2 className="text-xl font-semibold">Parameters Panel Permissions</h2>
      </div>

      {/* Bulk Operations */}
      <div className="bg-surface-secondary rounded-lg p-4 border border-border-light">
        <h3 className="text-lg font-medium mb-4 flex items-center gap-2">
          <Users className="w-5 h-5" />
          Bulk Operations
        </h3>
        <div className="flex flex-wrap items-center gap-4">
          <select
            value={bulkTargetRole}
            onChange={(e) => setBulkTargetRole(e.target.value)}
            className="px-3 py-2 border border-border-light rounded-md bg-surface-primary text-text-primary"
          >
            <option value="">Select Role</option>
            {roleOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          
          <div className="flex items-center gap-2">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                name="bulkAction"
                value="enable"
                checked={bulkEnabled === true}
                onChange={() => setBulkEnabled(true)}
                className="text-primary"
              />
              Enable Parameters
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                name="bulkAction"
                value="disable"
                checked={bulkEnabled === false}
                onChange={() => setBulkEnabled(false)}
                className="text-primary"
              />
              Disable Parameters
            </label>
          </div>
          
          <Button
            onClick={handleBulkOperation}
            disabled={!bulkTargetRole || bulkMutation.isPending}
            className="bg-primary text-primary-foreground hover:bg-primary/90"
          >
            {bulkMutation.isPending ? 'Processing...' : 'Apply Bulk Action'}
          </Button>
        </div>
      </div>

      {/* Individual Users */}
      <div className="bg-surface-secondary rounded-lg p-4 border border-border-light">
        <h3 className="text-lg font-medium mb-4 flex items-center gap-2">
          <User className="w-5 h-5" />
          Individual User Permissions ({users?.length || 0} users)
        </h3>
        
        {users && users.length > 0 ? (
          <div className="space-y-2 max-h-96 overflow-y-auto">
            {users.map((user: UserPermission) => (
              <div
                key={user._id}
                className={cn(
                  'flex items-center justify-between p-3 rounded-md border transition-colors',
                  user.hasParametersAccess
                    ? 'bg-green-50 border-green-200 dark:bg-green-900/20 dark:border-green-800'
                    : 'bg-surface-primary border-border-light'
                )}
              >
                <div className="flex items-center gap-3">
                  <div className={cn(
                    'w-3 h-3 rounded-full',
                    user.hasParametersAccess ? 'bg-green-500' : 'bg-gray-400'
                  )} />
                  <div>
                    <div className="font-medium">{user.name}</div>
                    <div className="text-sm text-text-secondary flex items-center gap-2">
                      {user.email}
                      <span className="inline-flex items-center gap-1 px-2 py-1 bg-surface-tertiary rounded-full text-xs">
                        <Shield className="w-3 h-3" />
                        {user.role}
                      </span>
                    </div>
                  </div>
                </div>
                
                <div className="flex items-center gap-3">
                  <span className={cn(
                    'text-sm font-medium',
                    user.hasParametersAccess ? 'text-green-600 dark:text-green-400' : 'text-gray-500'
                  )}>
                    {user.hasParametersAccess ? 'Enabled' : 'Disabled'}
                  </span>
                  {user.canToggle ? (
                    <Button
                      onClick={() => handleToggleUser(user._id, user.hasParametersAccess)}
                      disabled={toggleUserMutation.isPending}
                      size="sm"
                      variant={user.hasParametersAccess ? 'destructive' : 'default'}
                      className="min-w-[80px]"
                    >
                      {toggleUserMutation.isPending ? '...' : 
                        user.hasParametersAccess ? 'Revoke' : 'Grant'}
                    </Button>
                  ) : (
                    <span className="text-xs text-text-secondary bg-surface-tertiary px-2 py-1 rounded">
                      Admin (Always On)
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="text-center py-8 text-text-secondary">
            No users found
          </div>
        )}
      </div>

      <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg p-4">
        <h4 className="font-medium text-blue-800 dark:text-blue-200 mb-2">How Parameters Permissions Work:</h4>
        <ul className="text-sm text-blue-700 dark:text-blue-300 space-y-1">
          <li>• Administrators always have access to Parameters panel</li>
          <li>• Other users need explicit permission to see the Parameters panel</li>
          <li>• Parameters panel allows users to adjust model settings like temperature, max tokens, etc.</li>
          <li>• Use bulk operations to quickly grant/revoke access for entire user roles</li>
        </ul>
      </div>
    </div>
  );
}