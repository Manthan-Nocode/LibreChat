import { useState } from 'react';
import { X, Save, AlertCircle } from 'lucide-react';
import { cn } from '~/utils';
import { useToastContext } from '@librechat/client';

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
}

interface UserEditModalProps {
  user: User;
  isOpen: boolean;
  onClose: () => void;
  onSave: (updatedUser: Partial<User> & { monthlyBudget?: number; dailyTokenLimit?: number; unlimitedAccess?: boolean }) => Promise<void>;
}

export default function UserEditModal({ user, isOpen, onClose, onSave }: UserEditModalProps) {
  const [formData, setFormData] = useState({
    role: user.role,
    businessUnit: user.businessUnit || user.department || '',
    status: user.status,
    monthlyBudget: user.quota.monthlyBudget,
    dailyTokenLimit: user.quota.dailyTokenLimit,
    unlimitedAccess: false
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { showToast } = useToastContext();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);

    try {
      await onSave({
        role: formData.role,
        businessUnit: formData.businessUnit,
        status: formData.status,
        monthlyBudget: formData.monthlyBudget,
        dailyTokenLimit: formData.dailyTokenLimit,
        unlimitedAccess: formData.unlimitedAccess
      });
      showToast({
        message: 'User updated successfully!',
        status: 'success'
      });
      onClose();
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to update user';
      setError(errorMessage);
      showToast({
        message: errorMessage,
        status: 'error'
      });
    } finally {
      setSaving(false);
    }
  };

  const handleInputChange = (field: string, value: any) => {
    setFormData(prev => ({
      ...prev,
      [field]: value
    }));
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-surface-primary border border-border-light rounded-lg w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-border-light">
          <div>
            <h3 className="text-lg font-semibold text-text-primary">Edit User</h3>
            <p className="text-sm text-text-secondary">{user.name} ({user.email})</p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-text-secondary hover:text-text-primary hover:bg-surface-hover"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-6">
          {error && (
            <div className="flex items-center gap-3 p-4 bg-red-50 border border-red-200 rounded-lg text-red-800">
              <AlertCircle className="h-5 w-5 flex-shrink-0" />
              <p className="text-sm">{error}</p>
            </div>
          )}

          {/* Basic Information */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-sm font-medium text-text-primary mb-2">
                Role
              </label>
              <select
                value={formData.role}
                onChange={(e) => handleInputChange('role', e.target.value)}
                className="w-full rounded-lg border border-border-light bg-surface-primary px-3 py-2 text-text-primary focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              >
                <option value="employee">Employee</option>
                <option value="manager">Manager</option>
                <option value="c_level">C-Level Executive</option>
                <option value="admin">Administrator</option>
              </select>
              <p className="text-xs text-text-secondary mt-1">
                Determines default quotas and permissions
              </p>
            </div>

            <div>
              <label className="block text-sm font-medium text-text-primary mb-2">
                Business Unit
              </label>
              <select
                value={formData.businessUnit}
                onChange={(e) => handleInputChange('businessUnit', e.target.value)}
                className="w-full rounded-lg border border-border-light bg-surface-primary px-3 py-2 text-text-primary focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              >
                <option value="Technology">Technology</option>
                <option value="Strategy">Strategy</option>
                <option value="Digital">Digital</option>
                <option value="Operations">Operations</option>
                <option value="Finance">Finance</option>
                <option value="Marketing">Marketing</option>
                <option value="HR">HR</option>
                <option value="Risk & Compliance">Risk & Compliance</option>
                <option value="Customer Experience">Customer Experience</option>
                <option value="Data & Analytics">Data & Analytics</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-text-primary mb-2">
                Status
              </label>
              <select
                value={formData.status}
                onChange={(e) => handleInputChange('status', e.target.value)}
                className="w-full rounded-lg border border-border-light bg-surface-primary px-3 py-2 text-text-primary focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
                <option value="suspended">Suspended</option>
              </select>
            </div>
          </div>

          {/* Quota Settings */}
          <div className="border-t border-border-light pt-6">
            <h4 className="text-md font-medium text-text-primary mb-4">Quota Settings</h4>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className="block text-sm font-medium text-text-primary mb-2">
                  Monthly Budget ($)
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={formData.monthlyBudget}
                  onChange={(e) => handleInputChange('monthlyBudget', parseFloat(e.target.value) || 0)}
                  className="w-full rounded-lg border border-border-light bg-surface-primary px-3 py-2 text-text-primary focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                />
                <p className="text-xs text-text-secondary mt-1">
                  Total monthly spending limit including premium models
                </p>
              </div>

              <div>
                <label className="block text-sm font-medium text-text-primary mb-2">
                  Daily Token Limit
                </label>
                <input
                  type="number"
                  min="0"
                  step="1000"
                  value={formData.dailyTokenLimit}
                  onChange={(e) => handleInputChange('dailyTokenLimit', parseInt(e.target.value) || 0)}
                  className="w-full rounded-lg border border-border-light bg-surface-primary px-3 py-2 text-text-primary focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                />
                <p className="text-xs text-text-secondary mt-1">
                  Maximum tokens per day (resets daily)
                </p>
              </div>
            </div>

            <div className="mt-4">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={formData.unlimitedAccess}
                  onChange={(e) => handleInputChange('unlimitedAccess', e.target.checked)}
                  className="rounded border border-border-light focus:ring-primary"
                />
                <span className="text-sm text-text-primary">Grant unlimited access</span>
              </label>
              <p className="text-xs text-text-secondary mt-1 ml-6">
                Bypasses all quota restrictions (use with caution)
              </p>
            </div>
          </div>

          {/* Current Usage Summary */}
          <div className="border-t border-border-light pt-6">
            <h4 className="text-md font-medium text-text-primary mb-4">Current Usage</h4>
            
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-center">
              <div className="bg-surface-hover rounded-lg p-3">
                <div className="text-lg font-semibold text-text-primary">
                  ${user.quota.currentSpent.toFixed(2)}
                </div>
                <div className="text-xs text-text-secondary">Spent This Month</div>
              </div>
              
              <div className="bg-surface-hover rounded-lg p-3">
                <div className="text-lg font-semibold text-text-primary">
                  {user.quota.tokensUsed.toLocaleString()}
                </div>
                <div className="text-xs text-text-secondary">Tokens Used</div>
              </div>
              
              <div className="bg-surface-hover rounded-lg p-3">
                <div className="text-lg font-semibold text-text-primary">
                  {((user.quota.currentSpent / user.quota.monthlyBudget) * 100).toFixed(1)}%
                </div>
                <div className="text-xs text-text-secondary">Budget Used</div>
              </div>
              
              <div className="bg-surface-hover rounded-lg p-3">
                <div className="text-lg font-semibold text-text-primary">
                  ${(user.quota.monthlyBudget - user.quota.currentSpent).toFixed(2)}
                </div>
                <div className="text-xs text-text-secondary">Remaining</div>
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex justify-end gap-3 pt-6 border-t border-border-light">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="px-4 py-2 text-text-secondary hover:text-text-primary disabled:opacity-50"
            >
              Cancel
            </button>
            
            <button
              type="submit"
              disabled={saving}
              className={cn(
                'flex items-center gap-2 px-4 py-2 rounded-lg font-medium transition-colors',
                saving
                  ? 'bg-surface-hover text-text-secondary cursor-not-allowed'
                  : 'bg-primary text-primary-foreground hover:bg-primary/90'
              )}
            >
              {saving ? (
                <div className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}