import { useState, useEffect, useCallback } from 'react';
import { 
  X, 
  Save, 
  Building2, 
  DollarSign,
  Zap,
  Mail,
  Check,
  X as XIcon,
  Loader2
} from 'lucide-react';
import { cn } from '~/utils';
import { useToastContext } from '@librechat/client';
import { useUniversityAuth } from '~/hooks';
import TokenAllocationSlider from './TokenAllocationSlider';

interface CreateDepartmentModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (departmentData: any) => Promise<void>;
}

export default function CreateDepartmentModal({ isOpen, onClose, onSubmit }: CreateDepartmentModalProps) {
  const { token, hasAdminAccess } = useUniversityAuth();
  const [formData, setFormData] = useState({
    name: '',
    code: '',
    description: '',
    settings: {
      defaultBudget: 1000,
      defaultDailyAPILimit: 100,
      defaultMonthlyAPILimit: 3100, // Updated to be > 30x daily limit (100*30=3000)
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
    const [availability, setAvailability] = useState<{
    name: boolean | null;
    code: boolean | null;
    checking: boolean;
    message?: {
      name?: string;
      code?: string;
    };
  }>({
    name: null,
    code: null,
    checking: false
  });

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

  // Debounced availability check
  const checkAvailability = useCallback(async (name: string, code: string) => {
    if (!name.trim() && !code.trim()) {
      setAvailability(prev => ({ ...prev, name: null, code: null, message: undefined }));
      return;
    }

    setAvailability(prev => ({ ...prev, checking: true, message: undefined }));
    
    try {
      const params = new URLSearchParams();
      if (name.trim()) params.append('name', name.trim());
      if (code.trim()) params.append('code', code.trim().toUpperCase());

      const response = await fetch(`/api/university/departments/check-availability?${params}`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        credentials: 'include'
      });

      if (response.ok) {
        const data = await response.json();
        if (data.success) {
          const message: { name?: string; code?: string } = {};
          
          // Set specific field availability and messages
          if (data.conflicts?.name) {
            message.name = 'Department name already exists';
          }
          if (data.conflicts?.code) {
            message.code = 'Department code already exists';
          }
          
          console.log('🔍 Availability check result:', {
            name: formData.name,
            code: formData.code,
            conflicts: data.conflicts,
            available: data.available,
            existing: data.existingDepartment
          });
          
          setAvailability(prev => ({
            ...prev,
            name: !data.conflicts?.name,
            code: !data.conflicts?.code,
            message: Object.keys(message).length > 0 ? message : undefined
          }));
        }
      } else if (response.status === 401) {
        // Authentication failed - this shouldn't happen with proper token
        console.error('❌ Authentication failed for availability check');
        setAvailability(prev => ({
          ...prev,
          name: null,
          code: null,
          message: { 
            name: 'Unable to verify availability', 
            code: 'Unable to verify availability' 
          }
        }));
      }
    } catch (error) {
      console.error('Error checking department availability:', error);
      // If check fails, assume available to not block user
      setAvailability(prev => ({
        ...prev,
        name: null,
        code: null,
        message: undefined
      }));
    } finally {
      setAvailability(prev => ({ ...prev, checking: false }));
    }
  }, []);

  // Real-time validation for department name and code
  useEffect(() => {
    if (formData.name || formData.code) {
      checkAvailability(formData.name, formData.code);
    }
  }, [formData.name, formData.code]);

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
    
    // If availability check is still in progress, don't block submission
    // Let the server-side validation handle it
    if (!formData.name.trim()) {
      newErrors.name = 'Department name is required';
    } else if (!availability.checking && availability.name === false && availability.message?.name) {
      newErrors.name = availability.message.name;
    }
    
    if (!formData.code.trim()) {
      newErrors.code = 'Department code is required';
    } else if (formData.code.length > 10) {
      newErrors.code = 'Department code must be 10 characters or less';
    } else if (!availability.checking && availability.code === false && availability.message?.code) {
      newErrors.code = availability.message.code;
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
    
    // Wait a bit for availability check to complete if it's in progress
    if (availability.checking) {
      await new Promise(resolve => setTimeout(resolve, 300));
    }
    
    if (!validateForm()) {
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
      
      await onSubmit(cleanedData);
      onClose();
      // Reset form
      setFormData({
        name: '',
        code: '',
        description: '',
        settings: {
          defaultBudget: 1000,
          defaultDailyAPILimit: 100,
          defaultMonthlyAPILimit: 3100,
          allowedModels: ['gpt-4o-mini', 'claude-haiku', 'gemini-flash'],
          autoEnrollment: {
            enabled: false,
            emailDomains: [''],
            emailPatterns: ['']
          }
        }
      });
      setErrors({});
      setAvailability({ name: null, code: null, checking: false, message: undefined });
    } catch (error) {
      console.error('Error creating department:', error);
      
      // Handle authentication errors
      const errorMessage = error instanceof Error ? error.message : 'Failed to create department';
      if (errorMessage.includes('Authentication required') || errorMessage.includes('401') || errorMessage.includes('Unauthorized')) {
        showToast({
          message: 'Your session has expired. Please log in again to continue.',
          type: 'error'
        });
        return;
      }
      
      // Handle field-specific errors from submission
      const errorObj = error as Error & { fieldErrors?: { name?: string; code?: string } };
      if (errorObj.fieldErrors) {
        const newErrors: Record<string, string> = {};
        if (errorObj.fieldErrors.name) {
          newErrors.name = errorObj.fieldErrors.name;
        }
        if (errorObj.fieldErrors.code) {
          newErrors.code = errorObj.fieldErrors.code;
        }
        setErrors(newErrors);
        
        // Update availability state to reflect conflicts
        if (errorObj.fieldErrors.name) {
          setAvailability(prev => ({ 
            ...prev, 
            name: false,
            message: { ...prev.message, name: errorObj.fieldErrors.name }
          }));
        }
        if (errorObj.fieldErrors.code) {
          setAvailability(prev => ({ 
            ...prev, 
            code: false,
            message: { ...prev.message, code: errorObj.fieldErrors.code }
          }));
        }
      }
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-surface-primary">
      <div className="h-full w-full flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-border-light">
          <div className="flex items-center gap-3">
            <Building2 className="h-6 w-6 text-primary" />
            <h2 className="text-xl font-semibold text-text-primary">Create Department</h2>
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
                    <div className="relative">
                      <input
                        type="text"
                        value={formData.name}
                        onChange={(e) => handleInputChange('name', e.target.value)}
                        placeholder="e.g., Computer Science"
                                                className={cn(
                          "w-full px-3 py-2 border rounded-lg bg-surface-primary text-text-primary pr-10",
                          "focus:ring-2 focus:ring-primary/20 focus:border-primary",
                          errors.name ? "border-red-500" : 
                          availability.name === false ? "border-red-500" : 
                          availability.name === null ? "border-border-light" : "border-green-500"
                        )}
                      />
                      {formData.name && (
                        <div className="absolute right-2 top-1/2 transform -translate-y-1/2">
                          {availability.checking ? (
                            <Loader2 className="h-4 w-4 animate-spin text-gray-400" />
                          ) : availability.name === true ? (
                            <Check className="h-4 w-4 text-green-500" />
                          ) : availability.name === false ? (
                            <XIcon className="h-4 w-4 text-red-500" />
                          ) : null}
                        </div>
                      )}
                    </div>
                    {errors.name && <p className="text-red-500 text-sm mt-1">{errors.name}</p>}
                    {!errors.name && availability.name === false && formData.name && (
                      <p className="text-red-500 text-sm mt-1">{availability.message?.name || 'Department name already exists'}</p>
                    )}
                                      </div>
                  
                  <div>
                    <label className="block text-sm font-medium text-text-secondary mb-2">
                      Department Code *
                    </label>
                    <div className="relative">
                      <input
                        type="text"
                        value={formData.code}
                        onChange={(e) => handleInputChange('code', e.target.value.toUpperCase())}
                        placeholder="e.g., CS"
                        maxLength={10}
                                                className={cn(
                          "w-full px-3 py-2 border rounded-lg bg-surface-primary text-text-primary pr-10",
                          "focus:ring-2 focus:ring-primary/20 focus:border-primary",
                          errors.code ? "border-red-500" : 
                          availability.code === false ? "border-red-500" : 
                          availability.code === null ? "border-border-light" : "border-green-500"
                        )}
                      />
                      {formData.code && (
                        <div className="absolute right-2 top-1/2 transform -translate-y-1/2">
                          {availability.checking ? (
                            <Loader2 className="h-4 w-4 animate-spin text-gray-400" />
                          ) : availability.authError ? (
                            <div className="h-4 w-4 rounded-full bg-yellow-500 flex items-center justify-center">
                              <span className="text-xs text-white font-bold">!</span>
                            </div>
                          ) : availability.code === true ? (
                            <Check className="h-4 w-4 text-green-500" />
                          ) : availability.code === false ? (
                            <XIcon className="h-4 w-4 text-red-500" />
                          ) : null}
                        </div>
                      )}
                    </div>
                    {errors.code && <p className="text-red-500 text-sm mt-1">{errors.code}</p>}
                    {!errors.code && availability.code === false && formData.code && (
                      <p className="text-red-500 text-sm mt-1">{availability.message?.code || 'Department code already exists'}</p>
                    )}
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
              disabled={loading || availability.name === false || availability.code === false}
              className="flex items-center gap-2 px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? (
                <div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              {loading ? 'Creating...' : 'Create Department'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}