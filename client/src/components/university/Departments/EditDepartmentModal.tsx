import { useState, useEffect } from 'react';
import { 
  X, 
  Save, 
  Building2, 
  DollarSign,
  Zap,
  Mail
} from 'lucide-react';
import { cn } from '~/utils';
import { useToastContext } from '@librechat/client';
import { useAuthContext } from '~/hooks';
import TokenAllocationSlider from './TokenAllocationSlider';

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

interface EditDepartmentModalProps {
  isOpen: boolean;
  department: Department | null;
  onClose: () => void;
  onSubmit: () => void;
}

export default function EditDepartmentModal({ isOpen, department, onClose, onSubmit }: EditDepartmentModalProps) {
  const { showToast } = useToastContext();
  const { token } = useAuthContext();
  
  const [formData, setFormData] = useState({
    name: '',
    code: '',
    description: '',
    status: 'active' as 'active' | 'inactive' | 'archived',
    settings: {
      defaultBudget: 1000,
      defaultDailyAPILimit: 100,
      defaultMonthlyAPILimit: 3000,
      allowedModels: ['gpt-4o-mini', 'claude-haiku', 'gemini-flash'],
      autoEnrollment: {
        enabled: false,
        emailDomains: [''],
        emailPatterns: ['']
      }
    }
  });
  
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Populate form data when department changes
  useEffect(() => {
    if (department) {
      setFormData({
        name: department.name || '',
        code: department.code || '',
        description: department.description || '',
        status: department.status || 'active',
        settings: {
          defaultBudget: department.settings?.defaultBudget || 1000,
          defaultDailyAPILimit: department.settings?.defaultDailyAPILimit || 100,
          defaultMonthlyAPILimit: department.settings?.defaultMonthlyAPILimit || 3000,
          allowedModels: department.settings?.allowedModels || ['gpt-4o-mini', 'claude-haiku', 'gemini-flash'],
          autoEnrollment: {
            enabled: department.settings?.autoEnrollment?.enabled || false,
            emailDomains: department.settings?.autoEnrollment?.emailDomains?.length > 0 
              ? department.settings.autoEnrollment.emailDomains 
              : [''],
            emailPatterns: department.settings?.autoEnrollment?.emailPatterns?.length > 0 
              ? department.settings.autoEnrollment.emailPatterns 
              : ['']
          }
        }
      });
    }
  }, [department]);

  const modelOptions = [
    { id: 'gpt-5', name: 'GPT-5', tier: 'premium' },
    { id: 'claude-sonnet-4', name: 'Claude Sonnet 4', tier: 'premium' },
    { id: 'gemini-2.5-pro', name: 'Gemini 2.5 Pro', tier: 'premium' },
    { id: 'claude-opus-4.1', name: 'Claude Opus 4.1', tier: 'premium' },
    { id: 'gpt-5-mini', name: 'GPT-5 Mini', tier: 'cost-optimized' },
    { id: 'gpt-4o-mini', name: 'GPT-4o Mini', tier: 'cost-optimized' },
    { id: 'claude-haiku', name: 'Claude Haiku', tier: 'cost-optimized' },
    { id: 'gemini-flash', name: 'Gemini Flash', tier: 'cost-optimized' },
    { id: 'gpt-5-nano', name: 'GPT-5 Nano', tier: 'cost-optimized' }
  ];

  const handleInputChange = (field: string, value: any) => {
    const keys = field.split('.');
    if (keys.length === 1) {
      setFormData(prev => ({ ...prev, [field]: value }));
    } else if (keys.length === 2) {
      setFormData(prev => ({
        ...prev,
        [keys[0]]: { ...prev[keys[0] as keyof typeof prev], [keys[1]]: value }
      }));
    } else if (keys.length === 3) {
      setFormData(prev => ({
        ...prev,
        [keys[0]]: {
          ...prev[keys[0] as keyof typeof prev],
          [keys[1]]: { ...prev[keys[0] as keyof typeof prev][keys[1]], [keys[2]]: value }
        }
      }));
    }
    
    // Clear error when user starts typing
    if (errors[field]) {
      setErrors(prev => ({ ...prev, [field]: '' }));
    }
  };

  const validateForm = () => {
    const newErrors: Record<string, string> = {};
    
    if (!formData.name.trim()) {
      newErrors.name = 'Department name is required';
    }
    
    if (!formData.code.trim()) {
      newErrors.code = 'Department code is required';
    } else if (formData.code.length > 10) {
      newErrors.code = 'Department code must be 10 characters or less';
    }
    
    if (formData.settings.defaultBudget < 0) {
      newErrors['settings.defaultBudget'] = 'Budget must be positive';
    }
    
    if (formData.settings.defaultDailyAPILimit < 1) {
      newErrors['settings.defaultDailyAPILimit'] = 'Daily limit must be at least 1';
    }
    
    if (formData.settings.defaultMonthlyAPILimit < 1) {
      newErrors['settings.defaultMonthlyAPILimit'] = 'Monthly limit must be at least 1';
    }

    if (formData.settings.allowedModels.length === 0) {
      newErrors['settings.allowedModels'] = 'At least one model must be selected';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!department || !validateForm()) {
      return;
    }
    
    setLoading(true);
    try {
      // Clean up empty strings from arrays
      const cleanedData = {
        ...formData,
        code: formData.code.toUpperCase().trim(),
        settings: {
          ...formData.settings,
          autoEnrollment: {
            ...formData.settings.autoEnrollment,
            emailDomains: formData.settings.autoEnrollment.emailDomains.filter(d => d.trim()),
            emailPatterns: formData.settings.autoEnrollment.emailPatterns.filter(p => p.trim())
          }
        }
      };
      
      console.log('🚀 Updating department with data:', cleanedData);
      
      const response = await fetch(`/api/university/departments/${department._id}`, {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        credentials: 'include',
        body: JSON.stringify(cleanedData)
      });

      console.log('📡 Response status:', response.status);
      console.log('📡 Response headers:', Object.fromEntries(response.headers.entries()));

      if (response.ok) {
        const result = await response.json();
        showToast({
          message: `Department "${result.department.name}" has been updated successfully`,
          status: 'success',
          duration: 5000
        });
        onSubmit(); // Refresh the departments list
        onClose();
      } else {
        let errorMessage = 'Failed to update department';
        
        if (response.status === 401) {
          errorMessage = 'Authentication required. Please log in again.';
          console.log('❌ 401 Unauthorized - User needs to log in');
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
        
        showToast({
          message: errorMessage,
          status: 'error',
          duration: 7000
        });
      }
    } catch (error) {
      console.error('❌ Network/Parse error updating department:', error);
      showToast({
        message: error instanceof Error ? error.message : 'Failed to update department. Please check your connection.',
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
            <Building2 className="h-6 w-6 text-primary" />
            <h2 className="text-xl font-semibold text-text-primary">
              Edit Department: {department.name}
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-2 hover:bg-surface-hover rounded-lg text-text-secondary hover:text-text-primary"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-hidden">
          <div className="flex-1 overflow-y-auto">
            <div className="max-w-4xl mx-auto p-6 space-y-8">
              
              {/* Basic Information */}
              <div className="space-y-4">
                <h3 className="text-lg font-medium text-text-primary flex items-center gap-2">
                  <Building2 className="h-5 w-5" />
                  Basic Information
                </h3>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-text-secondary mb-2">
                      Department Name *
                    </label>
                    <input
                      type="text"
                      value={formData.name}
                      onChange={(e) => handleInputChange('name', e.target.value)}
                      placeholder="e.g., Computer Science"
                      className={cn(
                        "w-full px-3 py-2 border rounded-lg bg-surface-primary text-text-primary",
                        "focus:ring-2 focus:ring-primary/20 focus:border-primary",
                        errors.name ? "border-red-500" : "border-border-light"
                      )}
                    />
                    {errors.name && <p className="text-red-500 text-sm mt-1">{errors.name}</p>}
                  </div>
                  
                  <div>
                    <label className="block text-sm font-medium text-text-secondary mb-2">
                      Department Code *
                    </label>
                    <input
                      type="text"
                      value={formData.code}
                      onChange={(e) => handleInputChange('code', e.target.value.toUpperCase())}
                      placeholder="e.g., CS"
                      maxLength={10}
                      className={cn(
                        "w-full px-3 py-2 border rounded-lg bg-surface-primary text-text-primary",
                        "focus:ring-2 focus:ring-primary/20 focus:border-primary",
                        errors.code ? "border-red-500" : "border-border-light"
                      )}
                    />
                    {errors.code && <p className="text-red-500 text-sm mt-1">{errors.code}</p>}
                  </div>
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-text-secondary mb-2">
                    Description
                  </label>
                  <textarea
                    value={formData.description}
                    onChange={(e) => handleInputChange('description', e.target.value)}
                    placeholder="Brief description of the department"
                    rows={3}
                    className="w-full px-3 py-2 border border-border-light rounded-lg bg-surface-primary text-text-primary focus:ring-2 focus:ring-primary/20 focus:border-primary"
                  />
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-text-secondary mb-2">
                    Department Status *
                  </label>
                  <div className="flex gap-3">
                    {[
                      { value: 'active', label: 'Active', color: 'text-green-600', bgColor: 'bg-green-50', borderColor: 'border-green-200' },
                      { value: 'inactive', label: 'Inactive', color: 'text-yellow-600', bgColor: 'bg-yellow-50', borderColor: 'border-yellow-200' },
                      { value: 'archived', label: 'Archived', color: 'text-gray-600', bgColor: 'bg-gray-50', borderColor: 'border-gray-200' }
                    ].map((option) => (
                      <label key={option.value} className={cn(
                        "flex items-center gap-2 p-3 rounded-lg border-2 cursor-pointer transition-colors",
                        formData.status === option.value 
                          ? `${option.borderColor} ${option.bgColor} ${option.color}` 
                          : "border-border-light hover:bg-surface-hover"
                      )}>
                        <input
                          type="radio"
                          name="status"
                          value={option.value}
                          checked={formData.status === option.value}
                          onChange={(e) => handleInputChange('status', e.target.value as 'active' | 'inactive' | 'archived')}
                          className="sr-only"
                        />
                        <div className={cn(
                          "w-4 h-4 rounded-full border-2",
                          formData.status === option.value 
                            ? `border-current ${option.color}` 
                            : "border-border-light"
                        )}>
                          {formData.status === option.value && (
                            <div className="w-2 h-2 rounded-full bg-current mx-auto mt-0.5"></div>
                          )}
                        </div>
                        <span className="font-medium">{option.label}</span>
                      </label>
                    ))}
                  </div>
                  <p className="text-sm text-text-secondary mt-2">
                    {formData.status === 'active' && 'Active departments are fully operational and can be used by users.'}
                    {formData.status === 'inactive' && 'Inactive departments cannot be used by new users but retain existing data.'}
                    {formData.status === 'archived' && 'Archived departments are read-only and preserved for historical purposes.'}
                  </p>
                </div>
              </div>

              {/* Budget & Limits with Sliders */}
              <div className="space-y-6">
                <h3 className="text-lg font-medium text-text-primary flex items-center gap-2">
                  <DollarSign className="h-5 w-5" />
                  Budget & API Limits
                </h3>
                
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                  <div className="space-y-2">
                    <TokenAllocationSlider
                      label="Monthly Budget ($)"
                      value={formData.settings.defaultBudget}
                      onChange={(value) => handleInputChange('settings.defaultBudget', value)}
                      min={0}
                      max={10000}
                      step={50}
                    />
                    {errors['settings.defaultBudget'] && <p className="text-red-500 text-sm mt-1">{errors['settings.defaultBudget']}</p>}
                  </div>
                  
                  <div className="space-y-2">
                    <TokenAllocationSlider
                      label="Daily API Limit"
                      value={formData.settings.defaultDailyAPILimit}
                      onChange={(value) => handleInputChange('settings.defaultDailyAPILimit', value)}
                      min={1}
                      max={1000}
                      step={10}
                    />
                    {errors['settings.defaultDailyAPILimit'] && <p className="text-red-500 text-sm mt-1">{errors['settings.defaultDailyAPILimit']}</p>}
                  </div>
                  
                  <div className="space-y-2">
                    <TokenAllocationSlider
                      label="Monthly API Limit"
                      value={formData.settings.defaultMonthlyAPILimit}
                      onChange={(value) => handleInputChange('settings.defaultMonthlyAPILimit', value)}
                      min={1}
                      max={30000}
                      step={100}
                    />
                    {errors['settings.defaultMonthlyAPILimit'] && <p className="text-red-500 text-sm mt-1">{errors['settings.defaultMonthlyAPILimit']}</p>}
                  </div>
                </div>

                <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg p-4">
                  <div className="text-blue-800 dark:text-blue-200 text-sm">
                    <strong>Usage Guide:</strong> Budget controls monthly spending limits. Daily API limits control per-user requests per day. Monthly API limits control total department requests per month.
                  </div>
                </div>
              </div>

              {/* Allowed Models */}
              <div className="space-y-4">
                <h3 className="text-lg font-medium text-text-primary flex items-center gap-2">
                  <Zap className="h-5 w-5" />
                  Allowed AI Models
                </h3>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {modelOptions.map((model) => (
                    <label key={model.id} className="flex items-center gap-3 p-3 rounded-lg border border-border-light hover:bg-surface-hover cursor-pointer">
                      <input
                        type="checkbox"
                        checked={formData.settings.allowedModels.includes(model.id)}
                        onChange={(e) => {
                          const newModels = e.target.checked
                            ? [...formData.settings.allowedModels, model.id]
                            : formData.settings.allowedModels.filter(m => m !== model.id);
                          handleInputChange('settings.allowedModels', newModels);
                        }}
                        className="rounded border-border-light text-primary focus:ring-primary focus:ring-offset-0"
                      />
                      <div className="flex-1">
                        <div className="text-sm font-medium text-text-primary">{model.name}</div>
                        <div className={cn(
                          "text-xs capitalize",
                          model.tier === 'premium' ? "text-yellow-600" : "text-green-600"
                        )}>
                          {model.tier}
                        </div>
                      </div>
                    </label>
                  ))}
                </div>
                {errors['settings.allowedModels'] && <p className="text-red-500 text-sm mt-1">{errors['settings.allowedModels']}</p>}
              </div>

              {/* Auto-Enrollment */}
              <div className="space-y-4">
                <h3 className="text-lg font-medium text-text-primary flex items-center gap-2">
                  <Mail className="h-5 w-5" />
                  Auto-Enrollment Settings
                </h3>
                
                <div className="flex items-center gap-3">
                  <input
                    type="checkbox"
                    id="autoEnrollment"
                    checked={formData.settings.autoEnrollment.enabled}
                    onChange={(e) => handleInputChange('settings.autoEnrollment.enabled', e.target.checked)}
                    className="rounded border-border-light text-primary focus:ring-primary focus:ring-offset-0"
                  />
                  <label htmlFor="autoEnrollment" className="text-sm font-medium text-text-primary">
                    Enable automatic user enrollment based on email patterns
                  </label>
                </div>
                
                {formData.settings.autoEnrollment.enabled && (
                  <div className="ml-6 space-y-4">
                    <p className="text-sm text-text-secondary">
                      Configure email domains and patterns that should automatically assign users to this department.
                    </p>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div>
                        <label className="block text-sm font-medium text-text-secondary mb-2">
                          Email Domains (e.g., cs.university.edu)
                        </label>
                        <input
                          type="text"
                          value={formData.settings.autoEnrollment.emailDomains[0] || ''}
                          onChange={(e) => handleInputChange('settings.autoEnrollment.emailDomains', [e.target.value])}
                          placeholder="cs.university.edu"
                          className="w-full px-3 py-2 border border-border-light rounded-lg bg-surface-primary text-text-primary focus:ring-2 focus:ring-primary/20 focus:border-primary"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-text-secondary mb-2">
                          Email Patterns (e.g., *cs*, *comp*)
                        </label>
                        <input
                          type="text"
                          value={formData.settings.autoEnrollment.emailPatterns[0] || ''}
                          onChange={(e) => handleInputChange('settings.autoEnrollment.emailPatterns', [e.target.value])}
                          placeholder="*cs*"
                          className="w-full px-3 py-2 border border-border-light rounded-lg bg-surface-primary text-text-primary focus:ring-2 focus:ring-primary/20 focus:border-primary"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="flex justify-end gap-3 p-6 border-t border-border-light bg-surface-secondary">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-text-secondary hover:text-text-primary hover:bg-surface-hover rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="flex items-center gap-2 px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? (
                <div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              {loading ? 'Updating...' : 'Update Department'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}