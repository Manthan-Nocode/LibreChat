import React, { useState } from 'react';
import { 
  Dialog, 
  DialogContent, 
  DialogHeader, 
  DialogTitle,
  Button,
  Spinner,
  useToastContext
} from '@librechat/client';
import { useSelectBusinessUnitMutation } from '~/data-provider/BusinessUnit';
import { useQueryClient } from '@tanstack/react-query';
import { QueryKeys } from 'librechat-data-provider';

interface BusinessUnitSelectionModalProps {
  isOpen: boolean;
  onClose: () => void;
  userId?: string;
  isOnboarding?: boolean;
}

// Simple predefined business units list
const BUSINESS_UNITS = [
  'Operations',
  'Engineering', 
  'Marketing',
  'Sales',
  'HR',
  'Finance',
  'IT',
  'Legal',
  'Research & Development',
  'Customer Support',
  'Product Management',
  'Design'
];

const BusinessUnitSelectionModal: React.FC<BusinessUnitSelectionModalProps> = ({
  isOpen,
  onClose,
  userId,
  isOnboarding = false
}) => {
  const { showToast } = useToastContext();
  const queryClient = useQueryClient();
  const [selectedBusinessUnit, setSelectedBusinessUnit] = useState<string>('Operations');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Business unit selection mutation
  const selectBusinessUnitMutation = useSelectBusinessUnitMutation({
    onSuccess: (data) => {
      setIsSubmitting(false);
      if (data.success) {
        // Invalidate business unit status query to refetch
        queryClient.invalidateQueries([QueryKeys.businessUnits, 'status']);
        
        showToast({
          message: 'Business unit selected successfully!',
          status: 'success'
        });
        onClose();
      } else {
        showToast({
          message: data.message || 'Failed to select business unit',
          status: 'error'
        });
      }
    },
    onError: (error: any) => {
      setIsSubmitting(false);
      showToast({
        message: 'Failed to select business unit',
        status: 'error'
      });
    }
  });

  const handleSubmit = async () => {
    setIsSubmitting(true);
    selectBusinessUnitMutation.mutate({
      businessUnit: selectedBusinessUnit,
      isCustom: false
    });
  };

  return (
    <Dialog open={isOpen} onOpenChange={() => {}} modal>
      <DialogContent className="max-w-sm" onPointerDownOutside={(e) => e.preventDefault()} onEscapeKeyDown={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle className="text-center text-lg">
            Select Your Business Unit
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4 p-4">
          <p className="text-sm text-red-600 dark:text-red-400 text-center font-medium">
            ⚠️ Required: You must select a business unit to continue.
          </p>

          {/* Simple Dropdown */}
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              Business Unit
            </label>
            <select
              value={selectedBusinessUnit}
              onChange={(e) => setSelectedBusinessUnit(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent dark:bg-gray-700 dark:border-gray-600 dark:text-white"
            >
              {BUSINESS_UNITS.map((unit) => (
                <option key={unit} value={unit}>
                  {unit}
                </option>
              ))}
            </select>
          </div>

          {/* Action Button - MANDATORY */}
          <div className="pt-2">
            <Button
              onClick={handleSubmit}
              disabled={isSubmitting}
              className="w-full"
            >
              {isSubmitting ? <Spinner className="mr-2" /> : null}
              Continue
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default BusinessUnitSelectionModal;